import type { LifeTask, HomeProject, Workstream, WorkFolder, Routine, DayPlan, UserSettings, QuickNote } from '../types';
import type { CalendarViewConfig } from '../shared/calendar/calendarTypes';
import type { GanttViewConfig } from '../shared/gantt/ganttTypes';
import { validateHealthRecord } from './healthValidation';
import { DEFAULT_USER_SETTINGS } from './seedData';
import { taskToCloud, taskFromCloud, projectToCloud, projectFromCloud, workstreamToCloud, workstreamFromCloud, workFolderToCloud, workFolderFromCloud, calendarViewConfigToCloud, calendarViewConfigFromCloud, ganttViewConfigToCloud, ganttViewConfigFromCloud, routineToCloud, routineFromCloud, dayPlanToCloud, dayPlanFromCloud, settingsToCloud, quickNoteToCloud, quickNoteFromCloud, type CloudTask, type CloudCalendarViewConfig, type CloudGanttViewConfig, type CloudQuickNote } from './cloudMappers';

export type SyncRow = Record<string, unknown>;
export interface SyncEntity {
  cloud: string;
  local: string;
  toCloud: (userId: string, value: SyncRow) => SyncRow;
  fromCloud: (value: SyncRow, local?: SyncRow) => SyncRow;
  localKey: (value: SyncRow) => string | number;
  include?: (value: SyncRow) => boolean;
  optional?: boolean;
}
const object = (value: object): SyncRow => value as SyncRow;
const pairs = (names: string) => names.split(' ').map(pair => pair.split(':'));
function simple(cloud: string, local: string, names: string): SyncEntity {
  const fields = pairs('id:id ' + names);
  return {
    cloud, local, localKey: value => String(value.id),
    toCloud: (userId, value) => ({ user_id: userId, ...Object.fromEntries(fields.map(([a, b]) => [b, value[a] ?? null])) }),
    fromCloud: value => Object.fromEntries(fields.map(([a, b]) => [a, value[b] ?? undefined])),
  };
}
const plansEntity = simple(
  'plans',
  'plans',
  'title:title category:category description:description startDate:start_date targetDate:target_date status:status color:color icon:icon dependsOnPlanIds:depends_on_plan_ids createdAt:created_at updatedAt:updated_at'
);
const planMilestonesEntity = simple(
  'plan_milestones',
  'planMilestones',
  'planId:plan_id title:title order:order isCompleted:is_completed startDate:start_date targetDate:target_date completedAt:completed_at dependsOnMilestoneIds:depends_on_milestone_ids'
);
const numOrNull = (v: unknown): number | undefined =>
  v !== null && v !== undefined && Number.isFinite(Number(v)) ? Number(v) : undefined;
const boolOrNull = (v: unknown): boolean | undefined =>
  typeof v === 'boolean' ? v : undefined;
export const SYNC_ENTITIES: SyncEntity[] = [
  {
    cloud: 'finance_profiles',
    local: 'financeProfile',
    optional: true,
    localKey: () => 'default',
    toCloud: (uid, row) => ({
      id: uid,
      user_id: uid,
      currency: String(row.currency ?? 'ج.م'),
      payday_day: Number(row.paydayDay ?? 1),
      monthly_income: Number(row.monthlyIncome ?? 0),
      income_type: row.incomeType === 'variable' ? 'variable' : 'fixed',
      hide_balances: Boolean(row.hideBalances),
      last_payday_split_cycle: row.lastPaydaySplitCycle ?? null,
      is_demo_mode: Boolean(row.isDemoMode),
      category_limits: row.categoryLimits && typeof row.categoryLimits === 'object' ? row.categoryLimits : {},
      custom_categories: Array.isArray(row.customCategories) ? row.customCategories : [],
      quick_presets: Array.isArray(row.quickPresets) ? row.quickPresets : null,
      cycle_incomes: row.cycleIncomes && typeof row.cycleIncomes === 'object' ? row.cycleIncomes : {},
      auto_import_home_shopping: row.autoImportHomeShopping !== false,
      auto_import_worship_charity: row.autoImportWorshipCharity !== false,
      updated_at: row.updatedAt ?? new Date().toISOString(),
    }),
    fromCloud: (row) => ({
      id: 'default',
      currency: String(row.currency ?? 'ج.م'),
      paydayDay: Number(row.payday_day ?? 1),
      monthlyIncome: Number(row.monthly_income ?? 0),
      incomeType: row.income_type === 'variable' ? 'variable' : 'fixed',
      hideBalances: Boolean(row.hide_balances),
      lastPaydaySplitCycle: row.last_payday_split_cycle ?? null,
      isDemoMode: Boolean(row.is_demo_mode),
      categoryLimits: row.category_limits && typeof row.category_limits === 'object' ? row.category_limits : {},
      customCategories: Array.isArray(row.custom_categories) ? row.custom_categories : [],
      quickPresets: Array.isArray(row.quick_presets) ? row.quick_presets : undefined,
      cycleIncomes: row.cycle_incomes && typeof row.cycle_incomes === 'object' ? row.cycle_incomes : {},
      autoImportHomeShopping: row.auto_import_home_shopping !== false,
      autoImportWorshipCharity: row.auto_import_worship_charity !== false,
      updatedAt: row.updated_at ?? new Date().toISOString(),
    }),
  },
  {
    cloud: 'finance_commitments',
    local: 'financeCommitments',
    optional: true,
    localKey: (row) => String(row.id),
    toCloud: (uid, row) => ({
      id: row.id,
      user_id: uid,
      title: row.title,
      kind: row.kind,
      amount: Number(row.amount ?? 0),
      due_day: Number(row.dueDay ?? 1),
      is_active: row.isActive !== false,
      paid_cycles: Array.isArray(row.paidCycles) ? row.paidCycles : [],
      remind_in_today: row.remindInToday !== false,
      start_cycle_key: row.startCycleKey ?? null,
      total_months: row.totalMonths ?? null,
      paid_months_count: row.paidMonthsCount ?? null,
      my_turn_month: row.myTurnMonth ?? null,
      organizer: row.organizer ?? null,
      counts_as_savings: typeof row.countsAsSavings === 'boolean' ? row.countsAsSavings : null,
      payout_allocations: Array.isArray(row.payoutAllocations) ? row.payoutAllocations : null,
      payout_received: Boolean(row.payoutReceived),
      payout_cycle_key: row.payoutCycleKey ?? null,
      total_installments: row.totalInstallments ?? null,
      remaining_months: row.remainingMonths ?? null,
      notes: row.notes ?? null,
      created_at: row.createdAt,
      updated_at: row.updatedAt ?? row.createdAt,
    }),
    fromCloud: (row) => ({
      id: row.id,
      title: row.title,
      kind: row.kind,
      amount: Number(row.amount ?? 0),
      dueDay: Number(row.due_day ?? 1),
      isActive: row.is_active !== false,
      paidCycles: Array.isArray(row.paid_cycles) ? row.paid_cycles : [],
      remindInToday: row.remind_in_today !== false,
      startCycleKey: row.start_cycle_key ?? null,
      totalMonths: numOrNull(row.total_months),
      paidMonthsCount: numOrNull(row.paid_months_count),
      myTurnMonth: numOrNull(row.my_turn_month),
      organizer: row.organizer ?? undefined,
      countsAsSavings: boolOrNull(row.counts_as_savings),
      payoutAllocations: Array.isArray(row.payout_allocations) ? row.payout_allocations : undefined,
      payoutReceived: Boolean(row.payout_received),
      payoutCycleKey: row.payout_cycle_key ?? null,
      totalInstallments: numOrNull(row.total_installments),
      remainingMonths: numOrNull(row.remaining_months),
      notes: row.notes ?? undefined,
      createdAt: row.created_at,
      updatedAt: row.updated_at ?? row.created_at,
    }),
  },
  {
    cloud: 'finance_vaults',
    local: 'financeVaults',
    optional: true,
    localKey: (row) => String(row.id),
    toCloud: (uid, row) => ({
      id: row.id,
      user_id: uid,
      title: row.title,
      icon: row.icon ?? 'piggy',
      current_amount: Number(row.currentAmount ?? 0),
      target_amount: Number(row.targetAmount ?? 0),
      monthly_target: Number(row.monthlyTarget ?? 0),
      is_emergency: Boolean(row.isEmergency),
      linked_plan_id: row.linkedPlanId ?? null,
      is_archived: Boolean(row.isArchived),
      created_at: row.createdAt,
      updated_at: row.updatedAt ?? row.createdAt,
    }),
    fromCloud: (row) => ({
      id: row.id,
      title: row.title,
      icon: row.icon ?? 'piggy',
      currentAmount: Number(row.current_amount ?? 0),
      targetAmount: Number(row.target_amount ?? 0),
      monthlyTarget: Number(row.monthly_target ?? 0),
      isEmergency: Boolean(row.is_emergency),
      linkedPlanId: row.linked_plan_id ?? null,
      isArchived: Boolean(row.is_archived),
      createdAt: row.created_at,
      updatedAt: row.updated_at ?? row.created_at,
    }),
  },
  {
    cloud: 'finance_wishlist',
    local: 'financeWishlist',
    optional: true,
    localKey: (row) => String(row.id),
    toCloud: (uid, row) => ({
      id: row.id,
      user_id: uid,
      title: row.title,
      estimated_price: Number(row.estimatedPrice ?? 0),
      priority: row.priority ?? 'later',
      status: row.status ?? 'waiting',
      tier: row.tier ?? null,
      reward_trigger: row.rewardTrigger ?? null,
      reward_unlocked: Boolean(row.rewardUnlocked),
      linked_plan_id: row.linkedPlanId ?? null,
      linked_milestone_id: row.linkedMilestoneId ?? null,
      linked_reward_id: row.linkedRewardId ?? null,
      purchased_transaction_id: row.purchasedTransactionId ?? null,
      cooling_until: row.coolingUntil ?? null,
      saved_amount: row.savedAmount ?? null,
      notes: row.notes ?? null,
      created_at: row.createdAt,
      updated_at: row.updatedAt ?? row.createdAt,
    }),
    fromCloud: (row) => ({
      id: row.id,
      title: row.title,
      estimatedPrice: Number(row.estimated_price ?? 0),
      priority: row.priority ?? 'later',
      status: row.status ?? 'waiting',
      tier: row.tier ?? undefined,
      rewardTrigger: row.reward_trigger ?? undefined,
      rewardUnlocked: Boolean(row.reward_unlocked),
      linkedPlanId: row.linked_plan_id ?? null,
      linkedMilestoneId: row.linked_milestone_id ?? null,
      linkedRewardId: row.linked_reward_id ?? null,
      purchasedTransactionId: row.purchased_transaction_id ?? null,
      coolingUntil: row.cooling_until ?? null,
      savedAmount: numOrNull(row.saved_amount),
      notes: row.notes ?? undefined,
      createdAt: row.created_at,
      updatedAt: row.updated_at ?? row.created_at,
    }),
  },
  {
    cloud: 'finance_transactions',
    local: 'financeTransactions',
    optional: true,
    localKey: (row) => String(row.id),
    toCloud: (uid, row) => ({
      id: row.id,
      user_id: uid,
      cycle_key: row.cycleKey,
      kind: row.kind,
      amount: Number(row.amount ?? 0),
      title: row.title ?? '',
      category_id: row.categoryId ?? 'other',
      date: row.date,
      is_impulse: Boolean(row.isImpulse),
      commitment_id: row.commitmentId ?? null,
      vault_id: row.vaultId ?? null,
      source_type: row.sourceType ?? 'manual',
      source_id: row.sourceId ?? null,
      operation_id: row.operationId ?? null,
      payment_method: row.paymentMethod ?? null,
      notes: row.notes ?? null,
      created_at: row.createdAt,
      updated_at: row.updatedAt ?? row.createdAt,
    }),
    fromCloud: (row) => ({
      id: row.id,
      cycleKey: row.cycle_key,
      kind: row.kind,
      amount: Number(row.amount ?? 0),
      title: row.title ?? '',
      categoryId: row.category_id ?? 'other',
      date: row.date,
      isImpulse: Boolean(row.is_impulse),
      commitmentId: row.commitment_id ?? null,
      vaultId: row.vault_id ?? null,
      sourceType: row.source_type ?? 'manual',
      sourceId: row.source_id ?? null,
      operationId: row.operation_id ?? null,
      paymentMethod: row.payment_method ?? null,
      notes: row.notes ?? undefined,
      createdAt: row.created_at,
      updatedAt: row.updated_at ?? row.created_at,
    }),
  },
  {
    cloud: 'worship_settings',
    local: 'worshipSettings',
    optional: true,
    localKey: () => 'current_worship_settings',
    toCloud: (uid, row) => ({
      id: uid,
      user_id: uid,
      prayer_city: row.prayerCity ?? 'cairo',
      prayer_latitude: row.prayerLatitude ?? 30.0444,
      prayer_longitude: row.prayerLongitude ?? 31.2357,
      calculation_method: row.calculationMethod ?? 'Egyptian',
      quran_daily_goal_pages: row.quranDailyGoalPages ?? 4,
      quran_current_surah: row.quranCurrentSurah ?? 2,
      quran_current_ayah: row.quranCurrentAyah ?? 1,
      quran_current_page: row.quranCurrentPage ?? 2,
      tasbeeh_fullscreen_tap: row.tasbeehFullscreenTap ?? true,
      tasbeeh_vibrate_every: row.tasbeehVibrateEvery ?? 33,
      hide_charity_amounts: row.hideCharityAmounts ?? true,
      streak_freeze_count: row.streakFreezeCount ?? 0,
      updated_at: row.updatedAt ?? new Date().toISOString(),
    }),
    fromCloud: (row) => ({
      id: 'current_worship_settings',
      prayerCity: row.prayer_city ?? 'cairo',
      prayerLatitude: Number(row.prayer_latitude ?? 30.0444),
      prayerLongitude: Number(row.prayer_longitude ?? 31.2357),
      calculationMethod: row.calculation_method ?? 'Egyptian',
      quranDailyGoalPages: Number(row.quran_daily_goal_pages ?? 4),
      quranCurrentSurah: Number(row.quran_current_surah ?? 2),
      quranCurrentAyah: Number(row.quran_current_ayah ?? 1),
      quranCurrentPage: Number(row.quran_current_page ?? 2),
      tasbeehFullscreenTap: row.tasbeeh_fullscreen_tap ?? true,
      tasbeehVibrateEvery: Number(row.tasbeeh_vibrate_every ?? 33),
      hideCharityAmounts: row.hide_charity_amounts ?? true,
      streakFreezeCount: Number(row.streak_freeze_count ?? 0),
      updatedAt: row.updated_at ?? new Date().toISOString(),
    }),
  },
  {
    ...simple('prayer_daily_logs', 'prayerDailyLogs', 'logDate:log_date prayerCode:prayer_code status:status completedAt:completed_at'),
    optional: true,
  },
  {
    ...simple('worship_seasons', 'worshipSeasons', 'name:name seasonType:season_type startDate:start_date endDate:end_date khatmaTargetCount:khatma_target_count isActive:is_active createdAt:created_at'),
    optional: true,
  },
  {
    ...simple('wird_targets', 'wirdTargets', 'seasonId:season_id kind:kind codeOrKey:code_or_key title:title timeSlot:time_slot scheduleScope:schedule_scope targetCount:target_count minTarget:min_target sortOrder:sort_order isActive:is_active'),
    optional: true,
  },
  {
    ...simple('wird_logs', 'wirdLogs', 'wirdId:wird_id logDate:log_date completedCount:completed_count durationSeconds:duration_seconds charityAmount:charity_amount note:note operationId:operation_id completedAt:completed_at'),
    optional: true,
    fromCloud: row => ({
      ...simple('wird_logs', 'wirdLogs', 'wirdId:wird_id logDate:log_date completedCount:completed_count durationSeconds:duration_seconds charityAmount:charity_amount note:note operationId:operation_id completedAt:completed_at').fromCloud(row),
      charityAmount: row.charity_amount !== null && row.charity_amount !== undefined ? Number(row.charity_amount) : null,
      wirdId: row.wird_id ?? null,
      note: row.note ?? null,
    }),
  },
  {
    ...simple('quran_hifz_tracker', 'quranHifzTracker', 'surahNumber:surah_number fromAyah:from_ayah toAyah:to_ayah fromPage:from_page toPage:to_page strengthLevel:strength_level intervalDays:interval_days lastReviewedAt:last_reviewed_at nextReviewDate:next_review_date memorizedAt:memorized_at'),
    optional: true,
  },
  {
    ...simple('quran_logs', 'quranLogs', 'seasonId:season_id hifzTrackerId:hifz_tracker_id logDate:log_date activityType:activity_type surahNumber:surah_number fromAyah:from_ayah toAyah:to_ayah fromPage:from_page toPage:to_page pagesCount:pages_count qualityRating:quality_rating note:note createdAt:created_at'),
    optional: true,
    fromCloud: row => ({
      ...simple('quran_logs', 'quranLogs', 'seasonId:season_id hifzTrackerId:hifz_tracker_id logDate:log_date activityType:activity_type surahNumber:surah_number fromAyah:from_ayah toAyah:to_ayah fromPage:from_page toPage:to_page pagesCount:pages_count qualityRating:quality_rating note:note createdAt:created_at').fromCloud(row),
      pagesCount: Number(row.pages_count ?? 0),
    }),
  },
  {
    ...simple('learning_items', 'learningItems', 'spaceId:space_id goalPlanId:goal_plan_id itemType:item_type title:title authorOrTeacher:author_or_teacher totalUnits:total_units completedUnits:completed_units unitLabel:unit_label status:status targetDailyUnits:target_daily_units lastStudiedAt:last_studied_at createdAt:created_at updatedAt:updated_at'),
    optional: true,
    fromCloud: row => ({
      ...simple('learning_items', 'learningItems', 'spaceId:space_id goalPlanId:goal_plan_id itemType:item_type title:title authorOrTeacher:author_or_teacher totalUnits:total_units completedUnits:completed_units unitLabel:unit_label status:status targetDailyUnits:target_daily_units lastStudiedAt:last_studied_at createdAt:created_at updatedAt:updated_at').fromCloud(row),
      targetDailyUnits: Number(row.target_daily_units ?? 1),
    }),
  },
  {
    ...simple('learning_logs', 'learningLogs', 'learningItemId:learning_item_id logDate:log_date unitsCompleted:units_completed reflectionNote:reflection_note loggedAt:logged_at'),
    optional: true,
  },
  {
    cloud:'health_records', local:'healthRecords', optional:true, localKey:row=>String(row.id),
    toCloud:(uid,row)=>({id:uid+':'+row.id,user_id:uid,kind:row.kind,payload:row.data}),
    fromCloud:row=>{const data=row.payload as SyncRow;const record={id:row.kind==='preferences'?'health-preferences':data.id,kind:row.kind,data};validateHealthRecord(record);return record as unknown as SyncRow;},
  },
  {
    ...simple('household_items', 'householdItems', 'name:name normalizedName:normalized_name category:category defaultUnit:default_unit lowThreshold:low_threshold targetQuantity:target_quantity estimatedUnitPrice:estimated_unit_price createdAt:created_at updatedAt:updated_at'),
    optional: true,
    fromCloud: row => ({
      ...simple('household_items', 'householdItems', 'name:name normalizedName:normalized_name category:category defaultUnit:default_unit lowThreshold:low_threshold targetQuantity:target_quantity estimatedUnitPrice:estimated_unit_price createdAt:created_at updatedAt:updated_at').fromCloud(row),
      lowThreshold: row.low_threshold !== null && row.low_threshold !== undefined ? Number(row.low_threshold) : null,
      targetQuantity: row.target_quantity !== null && row.target_quantity !== undefined ? Number(row.target_quantity) : null,
      estimatedUnitPrice: row.estimated_unit_price !== null && row.estimated_unit_price !== undefined ? Number(row.estimated_unit_price) : null,
    }),
  },
  {
    ...simple('share_grants', 'shareGrants', 'invitedByUserId:invited_by_user_id sharedWithUserId:shared_with_user_id invitedEmail:invited_email userSpaceId:user_space_id taskId:task_id projectId:project_id goalPlanId:goal_plan_id workstreamId:workstream_id folderId:folder_id includeChildren:include_children targetTitle:target_title sectionScope:section_scope permission:permission status:status invitedAt:invited_at respondedAt:responded_at revokedAt:revoked_at partnerDisplayName:partner_display_name'),
    optional: true,
    // Work share_grants (whole workspace or workstream/folder/work-project) are managed exclusively via direct REST in workSharingService.ts
    // to prevent duplicate sync conflicts; Home & Plans share_grants continue using versioned sync.
    include: row => !(row.userSpaceId === 'work' || (!row.userSpaceId && !row.goalPlanId && Boolean(row.workstreamId || row.folderId || row.projectId))),
    fromCloud: row => ({
      ...simple('share_grants', 'shareGrants', 'invitedByUserId:invited_by_user_id sharedWithUserId:shared_with_user_id invitedEmail:invited_email userSpaceId:user_space_id taskId:task_id projectId:project_id goalPlanId:goal_plan_id workstreamId:workstream_id folderId:folder_id includeChildren:include_children targetTitle:target_title sectionScope:section_scope permission:permission status:status invitedAt:invited_at respondedAt:responded_at revokedAt:revoked_at partnerDisplayName:partner_display_name').fromCloud(row),
      sharedWithUserId: row.shared_with_user_id ?? null,
      invitedEmail: row.invited_email ?? null,
      userSpaceId: row.user_space_id ?? null,
      taskId: row.task_id ?? null,
      projectId: row.project_id ?? null,
      goalPlanId: row.goal_plan_id ?? null,
      workstreamId: row.workstream_id ?? null,
      folderId: row.folder_id ?? null,
      includeChildren: row.include_children === false ? false : true,
      targetTitle: row.target_title ?? null,
      respondedAt: row.responded_at ?? null,
      revokedAt: row.revoked_at ?? null,
      partnerDisplayName: row.partner_display_name ?? null,
    }),
    toCloud: (userId, row) => ({
      ...simple('share_grants', 'shareGrants', 'invitedByUserId:invited_by_user_id sharedWithUserId:shared_with_user_id invitedEmail:invited_email userSpaceId:user_space_id taskId:task_id projectId:project_id goalPlanId:goal_plan_id workstreamId:workstream_id folderId:folder_id includeChildren:include_children targetTitle:target_title sectionScope:section_scope permission:permission status:status invitedAt:invited_at respondedAt:responded_at revokedAt:revoked_at partnerDisplayName:partner_display_name').toCloud(userId, row),
      include_children: row.includeChildren === false ? false : true,
      target_title: row.targetTitle ?? null,
    }),
  },
  {
    ...simple('shopping_items', 'shoppingItems', 'title:title category:category storeContext:store_context quantityNeeded:quantity_needed unit:unit quantityText:quantity_text quantityPurchased:quantity_purchased quantityStocked:quantity_stocked isBought:is_bought boughtAt:bought_at boughtByUserId:bought_by_user_id priority:priority sourceType:source_type sourceInventoryItemId:source_inventory_item_id householdItemId:household_item_id sourceRecipeId:source_recipe_id legacyTaskId:legacy_task_id notes:notes archivedAt:archived_at createdAt:created_at updatedAt:updated_at'),
    optional: true,
    fromCloud: row => ({
      ...simple('shopping_items', 'shoppingItems', 'title:title category:category storeContext:store_context quantityNeeded:quantity_needed unit:unit quantityText:quantity_text quantityPurchased:quantity_purchased quantityStocked:quantity_stocked isBought:is_bought boughtAt:bought_at boughtByUserId:bought_by_user_id priority:priority sourceType:source_type sourceInventoryItemId:source_inventory_item_id householdItemId:household_item_id sourceRecipeId:source_recipe_id legacyTaskId:legacy_task_id notes:notes archivedAt:archived_at createdAt:created_at updatedAt:updated_at').fromCloud(row),
      quantityNeeded: row.quantity_needed !== null && row.quantity_needed !== undefined ? Number(row.quantity_needed) : null,
      quantityPurchased: row.quantity_purchased !== null && row.quantity_purchased !== undefined ? Number(row.quantity_purchased) : null,
      quantityStocked: row.quantity_stocked !== null && row.quantity_stocked !== undefined ? Number(row.quantity_stocked) : 0,
      boughtAt: row.bought_at ?? null,
      boughtByUserId: row.bought_by_user_id ?? null,
      sourceInventoryItemId: row.source_inventory_item_id ?? null,
      householdItemId: row.household_item_id ?? null,
      sourceRecipeId: row.source_recipe_id ?? null,
      legacyTaskId: row.legacy_task_id ?? null,
      archivedAt: row.archived_at ?? null,
      estimatedPrice: row.estimated_price !== null && row.estimated_price !== undefined ? Number(row.estimated_price) : null,
    }),
  },
  {
    ...simple('stock_receipts', 'stockReceipts', 'operationId:operation_id shoppingItemId:shopping_item_id inventoryItemId:inventory_item_id quantityAdded:quantity_added unit:unit location:location expiresOn:expires_on totalCost:total_cost receivedByUserId:received_by_user_id createdAt:created_at'),
    optional: true,
    fromCloud: row => ({
      ...simple('stock_receipts', 'stockReceipts', 'operationId:operation_id shoppingItemId:shopping_item_id inventoryItemId:inventory_item_id quantityAdded:quantity_added unit:unit location:location expiresOn:expires_on totalCost:total_cost receivedByUserId:received_by_user_id createdAt:created_at').fromCloud(row),
      quantityAdded: Number(row.quantity_added),
      expiresOn: row.expires_on ?? null,
      totalCost: row.total_cost !== null && row.total_cost !== undefined ? Number(row.total_cost) : null,
      receivedByUserId: row.received_by_user_id ?? null,
    }),
  },
  {
    ...simple('inventory_items', 'inventoryItems', 'householdItemId:household_item_id brand:brand name:name category:category location:location quantity:quantity unit:unit state:state approximate:approximate packageSize:package_size packageUnit:package_unit expiresOn:expires_on useFirst:use_first lowThreshold:low_threshold notes:notes lastCountedAt:last_counted_at history:history createdAt:created_at updatedAt:updated_at'),
    optional: true,
    fromCloud: row => ({ ...simple('inventory_items', 'inventoryItems', 'householdItemId:household_item_id brand:brand name:name category:category location:location quantity:quantity unit:unit state:state approximate:approximate packageSize:package_size packageUnit:package_unit expiresOn:expires_on useFirst:use_first lowThreshold:low_threshold notes:notes lastCountedAt:last_counted_at history:history createdAt:created_at updatedAt:updated_at').fromCloud(row), householdItemId: row.household_item_id ?? null, brand: row.brand ?? '', quantity: row.quantity ?? null, packageSize: row.package_size ?? null, expiresOn: row.expires_on ?? null, lowThreshold: row.low_threshold ?? null, lastCountedAt: row.last_counted_at ?? null }),
  },
  {
    ...simple('recipes', 'recipes', 'title:title mealTypes:meal_types ingredients:ingredients steps:steps notes:notes imageUrl:image_url videoUrl:video_url durationMinutes:duration_minutes servings:servings isFavorite:is_favorite isLight:is_light createdAt:created_at updatedAt:updated_at'),
    fromCloud: row => ({ id: row.id, title: row.title, mealTypes: row.meal_types, ingredients: row.ingredients, steps: row.steps, notes: row.notes, imageUrl: row.image_url, videoUrl: row.video_url, durationMinutes: row.duration_minutes ?? null, servings: row.servings ?? null, isFavorite: row.is_favorite, isLight: row.is_light, createdAt: row.created_at, updatedAt: row.updated_at }),
  },
  {
    cloud: 'profiles', local: 'settings', localKey: () => 'current_settings',
    toCloud: (uid, value) => settingsToCloud(uid, value as unknown as UserSettings),
    fromCloud: (row, local) => {
      const result = { ...DEFAULT_USER_SETTINGS, ...local } as SyncRow;
      for (const [key, value] of Object.entries(row)) {
        if (key === 'id' || key === 'updated_at' || value === null || value === undefined) continue;
        const camel = key.replace(/_([a-z])/g, (_, char: string) => char.toUpperCase());
        if (camel in DEFAULT_USER_SETTINGS || camel === 'todayPreferences') result[camel] = value;
      }
      result.id = 'current_settings';
      return result;
    },
  },
  simple('workout_logs', 'workoutLogs', 'routineId:routine_id routineName:routine_name completedAt:completed_at durationMinutes:duration_minutes exercisesCompleted:exercises_completed totalExercises:total_exercises weekNumber:week_number sessionCode:session_code prePainScore:pre_pain_score postPainScore:post_pain_score difficultyRating:difficulty_rating notes:notes'),
  {
    cloud: 'custom_routines', local: 'routines', localKey: value => String(value.id), include: value => value.isCustom === true,
    toCloud: (uid, value) => routineToCloud(uid, value as unknown as Routine),
    fromCloud: row => object(routineFromCloud(row as unknown as ReturnType<typeof routineToCloud>)),
  },
  {
    ...simple('weekly_schedule', 'weeklySchedule', 'dayOfWeek:day_of_week dayNameAr:day_name_ar routineId:routine_id isRestDay:is_rest_day restReason:rest_reason sessionCode:session_code weekNumber:week_number'),
    localKey: value => Number(value.dayOfWeek ?? value.day_of_week),
    toCloud: (uid, value) => ({ ...simple('weekly_schedule', '', 'dayOfWeek:day_of_week dayNameAr:day_name_ar routineId:routine_id isRestDay:is_rest_day restReason:rest_reason sessionCode:session_code weekNumber:week_number').toCloud(uid, value), id: uid + '_day_' + value.dayOfWeek }),
  },
  simple('azkar_logs', 'azkarLogs', 'date:date categoryKey:category_key categoryArabic:category_arabic totalDhikr:total_dhikr completedDhikr:completed_dhikr isFullyCompleted:is_fully_completed durationSeconds:duration_seconds completedAt:completed_at'),
  {
    cloud: 'life_tasks', local: 'tasks', localKey: value => String(value.id),
    toCloud: (uid, value) => taskToCloud(uid, value as unknown as LifeTask),
    fromCloud: (row, local) => object(taskFromCloud(row as CloudTask, local as unknown as LifeTask | undefined)),
  },
  {
    cloud: 'projects', local: 'projects', localKey: value => String(value.id),
    toCloud: (uid, value) => projectToCloud(uid, value as unknown as HomeProject),
    fromCloud: row => object(projectFromCloud(row as unknown as ReturnType<typeof projectToCloud>)),
  },
  {
    cloud: 'workstreams', local: 'workstreams', localKey: value => String(value.id),
    toCloud: (uid, value) => workstreamToCloud(uid, value as unknown as Workstream),
    fromCloud: row => object(workstreamFromCloud(row as unknown as ReturnType<typeof workstreamToCloud>)),
  },
  {
    cloud: 'work_folders', local: 'workFolders', optional: true, localKey: value => String(value.id),
    toCloud: (uid, value) => workFolderToCloud(uid, value as unknown as WorkFolder),
    fromCloud: row => object(workFolderFromCloud(row as unknown as ReturnType<typeof workFolderToCloud>)),
  },
  {
    cloud: 'calendar_view_configs', local: 'calendarViewConfigs', localKey: value => String(value.id),
    toCloud: (uid, value) => calendarViewConfigToCloud(uid, value as unknown as CalendarViewConfig),
    fromCloud: row => object(calendarViewConfigFromCloud(row as unknown as CloudCalendarViewConfig)),
  },
  {
    cloud: 'gantt_view_configs', local: 'ganttViewConfigs', localKey: value => String(value.id),
    toCloud: (uid, value) => ganttViewConfigToCloud(uid, value as unknown as GanttViewConfig),
    fromCloud: row => object(ganttViewConfigFromCloud(row as unknown as CloudGanttViewConfig)),
  },
  {
    ...plansEntity,
    toCloud: (uid, value) => {
      const payload: SyncRow = {
        ...plansEntity.toCloud(uid, value),
        depends_on_plan_ids: Array.isArray(value.dependsOnPlanIds) ? value.dependsOnPlanIds : [],
      };
      if (value.whyStatement !== undefined) payload.why_statement = value.whyStatement || null;
      if (value.horizon !== undefined) payload.horizon = value.horizon;
      if (value.cycleLabel !== undefined) payload.cycle_label = value.cycleLabel || null;
      if (typeof value.weeklyTargetMinutes === 'number') payload.weekly_target_minutes = value.weeklyTargetMinutes;
      if (value.isFavorite !== undefined) payload.is_favorite = Boolean(value.isFavorite);
      if (value.isArchived !== undefined) payload.is_archived = Boolean(value.isArchived);
      return payload;
    },
    fromCloud: row => ({
      ...plansEntity.fromCloud(row),
      startDate: typeof row.start_date === 'string' ? row.start_date : undefined,
      whyStatement: typeof row.why_statement === 'string' ? row.why_statement : undefined,
      horizon:
        row.horizon === 'quarter' || row.horizon === 'year' || row.horizon === 'ambition'
          ? row.horizon
          : undefined,
      cycleLabel: typeof row.cycle_label === 'string' ? row.cycle_label : undefined,
      weeklyTargetMinutes: numOrNull(row.weekly_target_minutes),
      isFavorite: typeof row.is_favorite === 'boolean' ? row.is_favorite : undefined,
      isArchived: typeof row.is_archived === 'boolean' ? row.is_archived : undefined,
      dependsOnPlanIds:
        Array.isArray(row.depends_on_plan_ids) && row.depends_on_plan_ids.length > 0
          ? row.depends_on_plan_ids
          : undefined,
    }),
  },
  {
    ...planMilestonesEntity,
    toCloud: (uid, value) => ({
      ...planMilestonesEntity.toCloud(uid, value),
      depends_on_milestone_ids: Array.isArray(value.dependsOnMilestoneIds)
        ? value.dependsOnMilestoneIds
        : [],
    }),
    fromCloud: row => ({
      ...planMilestonesEntity.fromCloud(row),
      startDate: typeof row.start_date === 'string' ? row.start_date : undefined,
      dependsOnMilestoneIds:
        Array.isArray(row.depends_on_milestone_ids) && row.depends_on_milestone_ids.length > 0
          ? row.depends_on_milestone_ids
          : undefined,
    }),
  },
  {
    cloud: 'goal_targets',
    local: 'goalTargets',
    optional: true,
    localKey: value => String(value.id),
    toCloud: (uid, row) => ({
      id: row.id,
      user_id: uid,
      plan_id: row.planId,
      title: row.title,
      kind: row.kind,
      start_value: Number(row.startValue ?? 0),
      current_value: Number(row.currentValue ?? 0),
      target_value: Number(row.targetValue ?? 100),
      unit: row.unit ?? null,
      currency: row.currency ?? null,
      linked_project_id: row.linkedProjectId ?? null,
      linked_learning_id: row.linkedLearningId ?? null,
      linked_vault_id: row.linkedVaultId ?? null,
      habit_signal_source: row.habitSignalSource ?? null,
      habit_window_days:
        typeof row.habitWindowDays === 'number' && Number.isFinite(row.habitWindowDays)
          ? row.habitWindowDays
          : null,
      sort_order: Number(row.sortOrder ?? 0),
      created_at: row.createdAt,
      updated_at: row.updatedAt ?? row.createdAt,
    }),
    fromCloud: row => ({
      id: String(row.id),
      planId: String(row.plan_id),
      title: String(row.title ?? ''),
      kind: row.kind,
      startValue: Number(row.start_value ?? 0),
      currentValue: Number(row.current_value ?? 0),
      targetValue: Number(row.target_value ?? 100),
      unit: typeof row.unit === 'string' ? row.unit : undefined,
      currency: typeof row.currency === 'string' ? row.currency : undefined,
      linkedProjectId: typeof row.linked_project_id === 'string' ? row.linked_project_id : undefined,
      linkedLearningId: typeof row.linked_learning_id === 'string' ? row.linked_learning_id : undefined,
      linkedVaultId: typeof row.linked_vault_id === 'string' ? row.linked_vault_id : undefined,
      habitSignalSource: typeof row.habit_signal_source === 'string' ? row.habit_signal_source : undefined,
      habitWindowDays: numOrNull(row.habit_window_days),
      sortOrder: Number(row.sort_order ?? 0),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at ?? row.created_at),
    }),
  },
  {
    cloud: 'goal_checkins',
    local: 'goalCheckins',
    optional: true,
    localKey: value => String(value.id),
    toCloud: (uid, row) => ({
      id: row.id,
      user_id: uid,
      plan_id: row.planId,
      log_date: row.logDate,
      kind: row.kind ?? 'checkin',
      health_status: row.healthStatus ?? null,
      progress_percent:
        typeof row.progressPercent === 'number' && Number.isFinite(row.progressPercent)
          ? Math.round(row.progressPercent)
          : null,
      step_title: row.stepTitle ?? null,
      note: String(row.note ?? ''),
      duration_minutes:
        typeof row.durationMinutes === 'number' && Number.isFinite(row.durationMinutes)
          ? Math.round(row.durationMinutes)
          : null,
      points_awarded:
        typeof row.pointsAwarded === 'number' && Number.isFinite(row.pointsAwarded)
          ? Math.round(row.pointsAwarded)
          : null,
      created_at: row.createdAt,
    }),
    fromCloud: row => ({
      id: String(row.id),
      planId: String(row.plan_id),
      logDate: String(row.log_date),
      kind:
        row.kind === 'proof' || row.kind === 'focus' || row.kind === 'checkin'
          ? row.kind
          : 'checkin',
      healthStatus:
        row.health_status === 'on_track' ||
        row.health_status === 'at_risk' ||
        row.health_status === 'off_track'
          ? row.health_status
          : undefined,
      progressPercent: numOrNull(row.progress_percent),
      stepTitle: typeof row.step_title === 'string' ? row.step_title : undefined,
      note: typeof row.note === 'string' ? row.note : '',
      durationMinutes: numOrNull(row.duration_minutes),
      pointsAwarded: numOrNull(row.points_awarded),
      createdAt: String(row.created_at),
    }),
  },
  simple('workout_schedules', 'workoutSchedules', 'dayOfWeek:day_of_week routineId:routine_id scheduledTime:scheduled_time sessionLabel:session_label durationMinutes:duration_minutes isEnabled:is_enabled'),
  {
    cloud: 'day_plans', local: 'dayPlans', localKey: value => String(value.date),
    toCloud: (uid, value) => dayPlanToCloud(uid, value as unknown as DayPlan),
    fromCloud: row => object(dayPlanFromCloud(row as unknown as ReturnType<typeof dayPlanToCloud>)),
  },
  {
    cloud: 'quick_notes',
    local: 'quickNotes',
    optional: true,
    localKey: value => String(value.id),
    toCloud: (uid, value) => quickNoteToCloud(uid, value as unknown as QuickNote),
    fromCloud: row => object(quickNoteFromCloud(row as unknown as CloudQuickNote)),
  },
];

export function entityKey(table: string, id: string) { return table + ':' + id; }
export function syncFingerprint(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(syncFingerprint).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.entries(value)
    .filter(([key, item]) => item !== undefined && key !== 'updated_at')
    .sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => {
      const normalized = typeof item === 'string' && /(_at|At)$/.test(key) && Number.isFinite(Date.parse(item)) ? new Date(item).toISOString() : item;
      return JSON.stringify(key) + ':' + syncFingerprint(normalized);
    }).join(',') + '}';
  return JSON.stringify(value);
}
