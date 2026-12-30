import type { SyncConflict } from '../../../db/database';
import { analyzeSyncConflict, buildDefaultMergeChoices } from './syncConflictDiff';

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

  // 6. Suppresses technical noise: mirror assigned_user_id UUID, board_order, completed_at (same status), identical attachments
  const noiseConflict: SyncConflict = {
    key: 'life_tasks:t5',
    table: 'life_tasks',
    entityId: 't5',
    local: {
      id: 't5',
      title: 'table view',
      status: 'DONE',
      is_completed: true,
      completed_at: '2026-12-30T09:53:59.588Z',
      board_order: 2000,
      assigned_user_id: '85e018da-a0f7-48ef-acf3-ae8183fd9bdb',
      assignees: [{ id: '85e018da-a0f7-48ef-acf3-ae8183fd9bdb', name: 'أنا' }],
      attachments: [
        { id: 'a1', name: 'image.png', storagePath: 'u/t5/a1.png', isCover: false },
      ],
      updated_at: '2026-12-30T09:53:59.588Z',
    },
    remote: {
      id: 't5',
      title: 'table view',
      status: 'DONE',
      is_completed: true,
      completed_at: '2026-12-30T11:41:46.319+00:00',
      board_order: 1000,
      assigned_user_id: null,
      assignees: null,
      attachments: [
        { id: 'a1', name: 'image.png', storagePath: 'u/t5/a1.png' },
      ],
      updated_at: '2026-12-30T11:41:46.319+00:00',
    },
    remoteRevision: 5,
    remoteDeleted: false,
    detectedAt: '2026-12-30T11:42:00.000Z',
  };
  const noiseAnalysis = analyzeSyncConflict(noiseConflict, {
    currentUserId: '85e018da-a0f7-48ef-acf3-ae8183fd9bdb',
  });
  check(
    'Suppresses board_order, redundant completed_at, mirror assigned_user_id UUID, and identical attachment noise',
    noiseAnalysis.changedFields.length === 1 &&
      noiseAnalysis.changedFields[0].key === 'assignees' &&
      noiseAnalysis.changedFields[0].localValue === 'أنا' &&
      !noiseAnalysis.summaryAr.includes('85e018da')
  );

  // 7. Standalone UUID assigned_user_id and ISO strings are humanized
  const humanConflict: SyncConflict = {
    key: 'life_tasks:t6',
    table: 'life_tasks',
    entityId: 't6',
    local: {
      id: 't6',
      title: 'Humanized',
      status: 'TODO',
      is_completed: false,
      assigned_user_id: '85e018da-a0f7-48ef-acf3-ae8183fd9bdb',
      completed_at: '2026-12-30T09:53:59.588Z',
    },
    remote: {
      id: 't6',
      title: 'Humanized',
      status: 'DONE',
      is_completed: true,
      assigned_user_id: '11111111-2222-3333-4444-555555555555',
      completed_at: '2026-12-30T11:41:46.319+00:00',
    },
    remoteRevision: 6,
    remoteDeleted: false,
    detectedAt: '2026-12-30T11:42:00.000Z',
  };
  const humanAnalysis = analyzeSyncConflict(humanConflict, {
    currentUserId: '85e018da-a0f7-48ef-acf3-ae8183fd9bdb',
  });
  const assigneeField = humanAnalysis.changedFields.find((f) => f.key === 'assigned_user_id');
  const completedAtField = humanAnalysis.changedFields.find((f) => f.key === 'completed_at');
  check(
    'Humanizes standalone UUIDs and ISO timestamps instead of showing raw strings',
    assigneeField?.localValue === 'أنا' &&
      assigneeField?.remoteValue === 'مستخدم مسجل' &&
      Boolean(completedAtField && !completedAtField.localValue.includes('T09:53:59') && !completedAtField.remoteValue.includes('T11:41:46'))
  );

  // 8. buildDefaultMergeChoices prefers non-empty values and falls back to newerSide
  const defaults = buildDefaultMergeChoices(
    [
      { key: 'title', localValue: 'عنوان', remoteValue: 'غير محدد' },
      { key: 'description', localValue: 'غير محدد', remoteValue: 'تفاصيل' },
      { key: 'status', localValue: 'لم تبدأ', remoteValue: 'مكتملة' },
    ],
    'local'
  );
  check(
    'buildDefaultMergeChoices prefers non-empty side and falls back to newerSide',
    defaults.title === 'local' && defaults.description === 'remote' && defaults.status === 'local'
  );

  // 9. Home space humanization (shopping store_context + userNames, inventory state vs priority, recipes meal_types & ingredients)
  const homeShopAnalysis = analyzeSyncConflict(
    {
      key: 'shopping_items:s1',
      table: 'shopping_items',
      entityId: 's1',
      local: {
        id: 's1',
        title: 'لبن',
        store_context: 'supermarket',
        priority: 'low',
        is_bought: true,
        bought_by_user_id: 'partner-uid-1',
        household_item_id: 'hh_1',
      },
      remote: {
        id: 's1',
        title: 'لبن',
        store_context: 'greengrocer',
        priority: 'high',
        is_bought: false,
        bought_by_user_id: null,
        household_item_id: 'hh_2',
      },
      remoteRevision: 3,
      remoteDeleted: false,
      detectedAt: '2026-12-30T12:00:00.000Z',
    },
    { userNames: { 'partner-uid-1': 'سارة' } }
  );
  const storeField = homeShopAnalysis.changedFields.find((f) => f.key === 'store_context');
  const prioField = homeShopAnalysis.changedFields.find((f) => f.key === 'priority');
  const buyerField = homeShopAnalysis.changedFields.find((f) => f.key === 'bought_by_user_id');

  const homeInvAnalysis = analyzeSyncConflict({
    key: 'inventory_items:i1',
    table: 'inventory_items',
    entityId: 'i1',
    local: { id: 'i1', name: 'سكر', state: 'low', quantity: 1, unit: 'كيلو' },
    remote: { id: 'i1', name: 'سكر', state: 'out', quantity: 0, unit: 'كيلو' },
    remoteRevision: 4,
    remoteDeleted: false,
    detectedAt: '2026-12-30T12:00:00.000Z',
  });
  const stateField = homeInvAnalysis.changedFields.find((f) => f.key === 'state');

  const homeRecipeAnalysis = analyzeSyncConflict({
    key: 'recipes:r1',
    table: 'recipes',
    entityId: 'r1',
    local: {
      id: 'r1',
      title: 'كشري',
      meal_types: ['lunch', 'dinner'],
      ingredients: [{ name: 'عدس', quantity: 'كوب' }],
    },
    remote: {
      id: 'r1',
      title: 'كشري',
      meal_types: ['lunch'],
      ingredients: [
        { name: 'عدس', quantity: 'كوب' },
        { name: 'رز', quantity: '2 كوب' },
      ],
    },
    remoteRevision: 2,
    remoteDeleted: false,
    detectedAt: '2026-12-30T12:00:00.000Z',
  });
  const mealField = homeRecipeAnalysis.changedFields.find((f) => f.key === 'meal_types');
  const ingField = homeRecipeAnalysis.changedFields.find((f) => f.key === 'ingredients');

  check(
    'Home conflict diff humanizes store_context, userNames, inventory state vs priority, and recipe fields while hiding internal FK noise',
    storeField?.localValue === 'سوبرماركت' &&
      storeField?.remoteValue === 'خضار وفاكهة' &&
      prioField?.localValue === 'منخفضة' &&
      buyerField?.localValue === 'سارة' &&
      !homeShopAnalysis.changedFields.some((f) => f.key === 'household_item_id') &&
      stateField?.localValue === 'قرب يخلص' &&
      stateField?.remoteValue === 'خلص' &&
      mealField?.localValue === 'غداء، عشاء' &&
      Boolean(ingField?.remoteValue.includes('2 مكونات'))
  );

  return results;
}
