import type { LifeTask, HomeProject, Workstream, Routine, DayPlan, UserSettings } from '../types';
import type { CalendarViewConfig } from '../shared/calendar/calendarTypes';
import type { GanttViewConfig } from '../shared/gantt/ganttTypes';
import { validateHealthRecord } from './healthValidation';
import { DEFAULT_USER_SETTINGS } from './seedData';
import { taskToCloud, taskFromCloud, projectToCloud, projectFromCloud, workstreamToCloud, workstreamFromCloud, calendarViewConfigToCloud, calendarViewConfigFromCloud, ganttViewConfigToCloud, ganttViewConfigFromCloud, routineToCloud, routineFromCloud, dayPlanToCloud, dayPlanFromCloud, settingsToCloud, type CloudTask, type CloudCalendarViewConfig, type CloudGanttViewConfig } from './cloudMappers';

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
export const SYNC_ENTITIES: SyncEntity[] = [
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
    ...simple('share_grants', 'shareGrants', 'invitedByUserId:invited_by_user_id sharedWithUserId:shared_with_user_id invitedEmail:invited_email userSpaceId:user_space_id taskId:task_id projectId:project_id goalPlanId:goal_plan_id sectionScope:section_scope permission:permission status:status invitedAt:invited_at respondedAt:responded_at revokedAt:revoked_at partnerDisplayName:partner_display_name'),
    optional: true,
    fromCloud: row => ({
      ...simple('share_grants', 'shareGrants', 'invitedByUserId:invited_by_user_id sharedWithUserId:shared_with_user_id invitedEmail:invited_email userSpaceId:user_space_id taskId:task_id projectId:project_id goalPlanId:goal_plan_id sectionScope:section_scope permission:permission status:status invitedAt:invited_at respondedAt:responded_at revokedAt:revoked_at partnerDisplayName:partner_display_name').fromCloud(row),
      sharedWithUserId: row.shared_with_user_id ?? null,
      invitedEmail: row.invited_email ?? null,
      userSpaceId: row.user_space_id ?? null,
      taskId: row.task_id ?? null,
      projectId: row.project_id ?? null,
      goalPlanId: row.goal_plan_id ?? null,
      respondedAt: row.responded_at ?? null,
      revokedAt: row.revoked_at ?? null,
      partnerDisplayName: row.partner_display_name ?? null,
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
    cloud: 'workstreams', local: 'workstreams', optional: true, localKey: value => String(value.id),
    toCloud: (uid, value) => workstreamToCloud(uid, value as unknown as Workstream),
    fromCloud: row => object(workstreamFromCloud(row as unknown as ReturnType<typeof workstreamToCloud>)),
  },
  {
    cloud: 'calendar_view_configs', local: 'calendarViewConfigs', optional: true, localKey: value => String(value.id),
    toCloud: (uid, value) => calendarViewConfigToCloud(uid, value as unknown as CalendarViewConfig),
    fromCloud: row => object(calendarViewConfigFromCloud(row as unknown as CloudCalendarViewConfig)),
  },
  {
    cloud: 'gantt_view_configs', local: 'ganttViewConfigs', optional: true, localKey: value => String(value.id),
    toCloud: (uid, value) => ganttViewConfigToCloud(uid, value as unknown as GanttViewConfig),
    fromCloud: row => object(ganttViewConfigFromCloud(row as unknown as CloudGanttViewConfig)),
  },
  {
    ...plansEntity,
    toCloud: (uid, value) => ({
      ...plansEntity.toCloud(uid, value),
      depends_on_plan_ids: Array.isArray(value.dependsOnPlanIds) ? value.dependsOnPlanIds : [],
    }),
    fromCloud: row => ({
      ...plansEntity.fromCloud(row),
      startDate: typeof row.start_date === 'string' ? row.start_date : undefined,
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
  simple('workout_schedules', 'workoutSchedules', 'dayOfWeek:day_of_week routineId:routine_id scheduledTime:scheduled_time sessionLabel:session_label durationMinutes:duration_minutes isEnabled:is_enabled'),
  {
    cloud: 'day_plans', local: 'dayPlans', localKey: value => String(value.date),
    toCloud: (uid, value) => dayPlanToCloud(uid, value as unknown as DayPlan),
    fromCloud: row => object(dayPlanFromCloud(row as unknown as ReturnType<typeof dayPlanToCloud>)),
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
