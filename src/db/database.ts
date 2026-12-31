import { workspaceStorage } from './workspaceScope';
import Dexie, { type Table } from 'dexie';
import type { HealthRecord } from '../types/health';
import type {
  Recipe,
  InventoryItem,
  HouseholdItem,
  ShoppingItem,
  StockReceipt,
  ShareGrant,
} from '../features/home/public';
import type {
  FinanceProfile,
  FinanceCommitment,
  FinanceTransaction,
  FinanceVault,
  FinanceWishlistItem,
} from '../features/finance/public';
import type {
  MarsaVaultItem,
  MarsaRestSession,
  MarsaGoodDayLetter,
  MarsaPreferences,
} from '../features/marsa/public';
import { CURRENT_WORKSPACE, workspaceDatabaseName } from './workspaceScope';
import { SYNC_ENTITIES, entityKey, syncFingerprint } from './syncEntities';
import { 
  Exercise, 
  Routine, 
  WeeklyScheduleItem, 
  WorkoutLog, 
  UserSettings, 
  LifeTask,
  HomeProject,
  Workstream,
  WorkFolder,
  GoalPlan,
  GoalTarget,
  GoalCheckin,
  PlanMilestone,
  WorkoutScheduleEntry 
} from '../types';
import type {
  AzkarLog,
  WorshipSettings,
  PrayerDailyLog,
  WorshipSeason,
  WirdTarget,
  WirdLog,
  QuranHifzTracker,
  QuranLog,
  LearningItem,
  LearningLog,
} from '../features/worship/public';
import type { DayPlan } from '../types/tasks';
import type { QuickNote, QuickNoteImageRecord } from '../types/quickNotes';
import type { CalendarViewConfig } from '../shared/calendar/calendarTypes';
import type { GanttViewConfig } from '../shared/gantt/ganttTypes';
import { DEFAULT_USER_SETTINGS } from './seeds/tipsAndDefaults';

export interface PendingSyncItem {
  id?: number;
  table: 
    | 'workout_logs' 
    | 'life_tasks' 
    | 'azkar_logs' 
    | 'profiles' 
    | 'custom_routines' 
    | 'weekly_schedule'
    | 'projects'
    | 'plans'
    | 'plan_milestones'
    | 'goal_targets'
    | 'goal_checkins'
    | 'workout_schedules'
    | 'day_plans'
    | 'recipes'
    | 'household_items'
    | 'inventory_items'
    | 'shopping_items'
    | 'stock_receipts'
    | 'share_grants'
    | 'health_records'
    | 'worship_settings'
    | 'prayer_daily_logs'
    | 'worship_seasons'
    | 'wird_targets'
    | 'wird_logs'
    | 'quran_hifz_tracker'
    | 'quran_logs'
    | 'learning_items'
    | 'learning_logs'
    | 'workstreams'
    | 'work_folders'
    | 'calendar_view_configs'
    | 'gantt_view_configs'
    | 'finance_profiles'
    | 'finance_commitments'
    | 'finance_vaults'
    | 'finance_wishlist'
    | 'finance_transactions'
    | 'quick_notes';
  entityId: string;
  action: 'upsert' | 'delete';
  data: Record<string, unknown> | null;
  userId: string;
  timestamp: string;
  retryCount: number;
  nextRetryAt?: number;
  status: 'pending' | 'failed';
  lastError?: string;
  isCreatedOffline?: boolean;
  operationId?: string;
  expectedRevision?: number;
}

export interface SyncBaseline {
  key: string;
  table: string;
  entityId: string;
  revision: number;
  deleted: boolean;
  fingerprint: string | null;
  basePayload?: Record<string, unknown> | null;
  localKey?: string | number;
  allowRestore?: boolean;
}

export interface SyncConflict {
  key: string;
  table: string;
  entityId: string;
  local: Record<string, unknown> | null;
  remote: Record<string, unknown> | null;
  remoteRevision: number;
  remoteDeleted: boolean;
  detectedAt: string;
}

export class RoutineDatabase extends Dexie {
  healthRecords!: Table<HealthRecord, string>;
  exercises!: Table<Exercise, string>;
  routines!: Table<Routine, string>;
  weeklySchedule!: Table<WeeklyScheduleItem, number>;
  workoutLogs!: Table<WorkoutLog, string>;
  settings!: Table<UserSettings, string>;
  azkarLogs!: Table<AzkarLog, string>;
  tasks!: Table<LifeTask, string>;
  pendingSync!: Table<PendingSyncItem, number>;
  projects!: Table<HomeProject, string>;
  plans!: Table<GoalPlan, string>;
  planMilestones!: Table<PlanMilestone, string>;
  goalTargets!: Table<GoalTarget, string>;
  goalCheckins!: Table<GoalCheckin, string>;
  workoutSchedules!: Table<WorkoutScheduleEntry, string>;
  dayPlans!: Table<DayPlan, string>;
  syncBaselines!: Table<SyncBaseline, string>;
  syncConflicts!: Table<SyncConflict, string>;
  recipes!: Table<Recipe, string>;
  householdItems!: Table<HouseholdItem, string>;
  inventoryItems!: Table<InventoryItem, string>;
  shoppingItems!: Table<ShoppingItem, string>;
  stockReceipts!: Table<StockReceipt, string>;
  shareGrants!: Table<ShareGrant, string>;
  worshipSettings!: Table<WorshipSettings, string>;
  prayerDailyLogs!: Table<PrayerDailyLog, string>;
  worshipSeasons!: Table<WorshipSeason, string>;
  wirdTargets!: Table<WirdTarget, string>;
  wirdLogs!: Table<WirdLog, string>;
  quranHifzTracker!: Table<QuranHifzTracker, string>;
  quranLogs!: Table<QuranLog, string>;
  learningItems!: Table<LearningItem, string>;
  learningLogs!: Table<LearningLog, string>;
  workstreams!: Table<Workstream, string>;
  workFolders!: Table<WorkFolder, string>;
  calendarViewConfigs!: Table<CalendarViewConfig, string>;
  ganttViewConfigs!: Table<GanttViewConfig, string>;
  financeProfile!: Table<FinanceProfile, string>;
  financeCommitments!: Table<FinanceCommitment, string>;
  financeTransactions!: Table<FinanceTransaction, string>;
  financeVaults!: Table<FinanceVault, string>;
  financeWishlist!: Table<FinanceWishlistItem, string>;
  marsaVaultItems!: Table<MarsaVaultItem, string>;
  marsaRestSessions!: Table<MarsaRestSession, string>;
  marsaGoodDayLetters!: Table<MarsaGoodDayLetter, string>;
  marsaPreferences!: Table<MarsaPreferences, string>;
  quickNotes!: Table<QuickNote, string>;
  quickNoteImages!: Table<QuickNoteImageRecord, string>;

  constructor(name = workspaceDatabaseName(CURRENT_WORKSPACE)) {
    super(name);
    this.version(1).stores({
      exercises: 'id, category, isFavorite, createdAt',
      routines: 'id, isDefault, isMiniRescue, weekNumber, sessionCode',
      weeklySchedule: 'dayOfWeek, routineId',
      workoutLogs: 'id, routineId, completedAt, weekNumber, sessionCode',
      settings: 'id'
    });

    this.version(2).stores({
      exercises: 'id, category, isFavorite, createdAt',
      routines: 'id, isDefault, isMiniRescue, weekNumber, sessionCode',
      weeklySchedule: 'dayOfWeek, routineId',
      workoutLogs: 'id, routineId, completedAt, weekNumber, sessionCode',
      settings: 'id',
      azkarLogs: 'id, date, categoryKey, isFullyCompleted, completedAt',
      tasks: 'id, spaceId, isCompleted, dueDate, priority'
    });

    this.version(3).stores({
      exercises: 'id, category, isFavorite, createdAt',
      routines: 'id, isDefault, isMiniRescue, weekNumber, sessionCode',
      weeklySchedule: 'dayOfWeek, routineId',
      workoutLogs: 'id, routineId, completedAt, weekNumber, sessionCode',
      settings: 'id',
      azkarLogs: 'id, date, categoryKey, isFullyCompleted, completedAt',
      tasks: 'id, spaceId, isCompleted, dueDate, priority',
      pendingSync: '++id, entityId, status, nextRetryAt, [table+entityId]'
    });

    this.version(4).stores({
      exercises: 'id, category, isFavorite, createdAt',
      routines: 'id, isDefault, isMiniRescue, weekNumber, sessionCode',
      weeklySchedule: 'dayOfWeek, routineId',
      workoutLogs: 'id, routineId, completedAt, weekNumber, sessionCode',
      settings: 'id',
      azkarLogs: 'id, date, categoryKey, isFullyCompleted, completedAt',
      tasks: 'id, spaceId, isCompleted, dueDate, priority, sourceType, projectId, planId',
      pendingSync: '++id, entityId, status, nextRetryAt, [table+entityId]',
      projects: 'id, status, createdAt',
      plans: 'id, category, status, createdAt',
      planMilestones: 'id, planId, isCompleted, order',
      workoutSchedules: 'id, dayOfWeek, scheduledTime, isEnabled'
    });

    this.version(5).stores({
      tasks: 'id, spaceId, isCompleted, status, dueDate, priority, sourceType, projectId, planId'
    });
    this.version(6).stores({ dayPlans: 'date, updatedAt' });
    this.version(7).stores({
      pendingSync: '++id, entityId, userId, status, nextRetryAt, [table+entityId], [userId+table+entityId]',
    });
    this.version(8).stores({ syncBaselines: 'key, table', syncConflicts: 'key, table' }).upgrade(async transaction => {
      const owner = name.match(/^LifeOS_user_([a-zA-Z0-9-]+)_v1$/);
      if (!owner) return;
      const userId = owner[1];
      for (const entity of SYNC_ENTITIES) {
        if (!['settings','workoutLogs','routines','weeklySchedule','azkarLogs','tasks','projects','plans','planMilestones','workoutSchedules','dayPlans'].includes(entity.local)) continue; // Freeze v8's stores: later schemas are not available in this upgrade transaction.
        for (const row of await transaction.table(entity.local).toArray()) {
          if (entity.include && !entity.include(row)) continue;
          const payload = entity.toCloud(userId, row);
          await transaction.table('syncBaselines').put({ key: entityKey(entity.cloud, String(payload.id)),
            table: entity.cloud, entityId: String(payload.id), revision: 0, deleted: false,
            localKey: entity.localKey(row), fingerprint: syncFingerprint(payload) });
        }
      }
    });
    this.version(9).stores({ recipes: 'id, title, updatedAt, *mealTypes' });
    this.version(10).stores({ inventoryItems: 'id, name, category, location, expiresOn, updatedAt' });
    this.version(11).stores({
      shoppingItems: 'id, title, category, storeContext, isBought, sourceInventoryItemId, legacyTaskId, archivedAt, updatedAt',
      stockReceipts: 'id, &operationId, shoppingItemId, inventoryItemId, createdAt',
    });
    this.version(12).stores({ healthRecords: 'id, kind' });
    this.version(13).stores({
      worshipSettings: 'id, updatedAt',
      prayerDailyLogs: 'id, &[logDate+prayerCode], logDate, prayerCode, status',
      worshipSeasons: 'id, seasonType, isActive, startDate, endDate',
      wirdTargets: 'id, kind, seasonId, timeSlot, scheduleScope, sortOrder, isActive',
      wirdLogs: 'id, &operationId, wirdId, logDate, completedAt',
      quranHifzTracker: 'id, surahNumber, nextReviewDate, strengthLevel',
      quranLogs: 'id, logDate, activityType, seasonId, hifzTrackerId, createdAt',
      learningItems: 'id, spaceId, goalPlanId, itemType, status, lastStudiedAt',
      learningLogs: 'id, learningItemId, logDate, loggedAt',
    });
    this.version(14).stores({
      householdItems: 'id, &normalizedName, name, category, updatedAt',
      inventoryItems: 'id, householdItemId, name, category, location, expiresOn, updatedAt',
      shoppingItems: 'id, title, category, storeContext, isBought, sourceInventoryItemId, householdItemId, sourceRecipeId, legacyTaskId, archivedAt, updatedAt',
      shareGrants: 'id, invitedByUserId, sharedWithUserId, invitedEmail, userSpaceId, sectionScope, status, invitedAt',
    }).upgrade(async transaction => {
      // Lossless migration: build HOUSEHOLD_ITEM catalog from existing inventoryItems
      // and link every batch + linked shoppingItem to its householdItemId without dropping any data.
      const normalize = (value: string) =>
        value
          .normalize('NFKC')
          .toLowerCase()
          .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
          .replace(/[أإآٱ]/g, 'ا')
          .replace(/ى/g, 'ي')
          .replace(/ة/g, 'ه')
          .replace(/\s+/g, ' ')
          .trim();

      const batches = (await transaction.table('inventoryItems').toArray()) as InventoryItem[];
      const catalogByNorm = new Map<string, HouseholdItem>();
      const batchToCatalog = new Map<string, string>();
      const now = new Date().toISOString();

      for (const batch of batches) {
        const norm = normalize(batch.name || '');
        if (!norm) continue;
        let item = catalogByNorm.get(norm);
        if (!item) {
          item = {
            id: batch.householdItemId || (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `hi_${batch.id}`),
            name: batch.name.trim(),
            normalizedName: norm,
            category: batch.category || '',
            defaultUnit: batch.unit || '',
            lowThreshold: batch.lowThreshold ?? null,
            targetQuantity: null,
            estimatedUnitPrice: null,
            createdAt: batch.createdAt || now,
            updatedAt: batch.updatedAt || now,
          };
          catalogByNorm.set(norm, item);
          await transaction.table('householdItems').put(item);
        } else {
          let changed = false;
          if (!item.category && batch.category) { item.category = batch.category; changed = true; }
          if (!item.defaultUnit && batch.unit) { item.defaultUnit = batch.unit; changed = true; }
          if (item.lowThreshold === null && batch.lowThreshold !== null) { item.lowThreshold = batch.lowThreshold; changed = true; }
          if (changed) await transaction.table('householdItems').put(item);
        }

        batchToCatalog.set(batch.id, item.id);
        if (batch.householdItemId !== item.id || batch.brand === undefined) {
          await transaction.table('inventoryItems').put({
            ...batch,
            householdItemId: item.id,
            brand: batch.brand ?? '',
          });
        }
      }

      const shoppingRows = (await transaction.table('shoppingItems').toArray()) as ShoppingItem[];
      for (const row of shoppingRows) {
        const linkedCatalogId =
          row.householdItemId ??
          (row.sourceInventoryItemId ? batchToCatalog.get(row.sourceInventoryItemId) ?? null : null) ??
          catalogByNorm.get(normalize(row.title || ''))?.id ??
          null;
        if (linkedCatalogId && row.householdItemId !== linkedCatalogId) {
          await transaction.table('shoppingItems').put({
            ...row,
            householdItemId: linkedCatalogId,
          });
        }
      }
    });
    this.version(15).stores({
      workstreams: 'id, engagementType, sortOrder, isArchived, updatedAt',
      tasks: 'id, spaceId, isCompleted, status, dueDate, priority, sourceType, projectId, planId, workstreamId',
      projects: 'id, status, workstreamId, createdAt',
    });
    this.version(16).stores({
      calendarViewConfigs: 'id, scopeKey, updatedAt',
      tasks: 'id, spaceId, isCompleted, status, startDate, dueDate, priority, sourceType, projectId, planId, workstreamId',
    });
    this.version(17).stores({
      ganttViewConfigs: 'id, scopeKey, updatedAt',
    });
    this.version(18).stores({
      // Combined additive schema so upgrades from v14, HEAD v17, or origin/main v17 all end up identical.
      workstreams: 'id, engagementType, sortOrder, isArchived, updatedAt',
      tasks: 'id, spaceId, isCompleted, status, startDate, dueDate, priority, sourceType, projectId, planId, workstreamId',
      projects: 'id, status, workstreamId, createdAt',
      calendarViewConfigs: 'id, scopeKey, updatedAt',
      ganttViewConfigs: 'id, scopeKey, updatedAt',
      financeProfile: 'id, updatedAt',
      financeCommitments: 'id, kind, isActive, dueDay, updatedAt',
      financeTransactions: 'id, cycleKey, categoryId, kind, date, operationId, sourceId, createdAt',
      financeVaults: 'id, isEmergency, linkedPlanId, isArchived, updatedAt',
      financeWishlist: 'id, status, priority, linkedPlanId, linkedMilestoneId, linkedRewardId, createdAt',
      marsaVaultItems: 'id, kind, status, context, mood, duration, memoryStamp, createdAt, updatedAt',
      marsaRestSessions: 'id, status, startedAt, endedAt, createdAt',
      marsaGoodDayLetters: 'id, isSealed, createdAt, openedAt',
      marsaPreferences: 'id, updatedAt',
    });
    this.version(19).stores({
      workstreams: 'id, engagementType, sortOrder, isFavorite, isArchived, updatedAt',
      projects: 'id, status, workstreamId, isFavorite, isArchived, createdAt',
    });
    this.version(20).stores({
      workFolders: 'id, workstreamId, sortOrder, isFavorite, isArchived, updatedAt',
      projects: 'id, status, workstreamId, folderId, isFavorite, isArchived, createdAt',
    });
    this.version(21).stores({
      plans: 'id, category, status, horizon, isFavorite, isArchived, createdAt',
      goalTargets: 'id, planId, kind, linkedProjectId, linkedLearningId, linkedVaultId, sortOrder, updatedAt',
      goalCheckins: 'id, planId, logDate, kind, createdAt',
    });
    this.version(22).stores({
      quickNotes: 'id, isPinned, isArchived, spaceId, updatedAt, createdAt',
      quickNoteImages: 'id, noteId, createdAt',
    });
  }
}

export const db = new RoutineDatabase();

// Initialize DB with seed data on first run or when updated
export async function initializeDatabase(forceRefresh: boolean = false): Promise<void> {
  try {
    const [exerciseCount, routineCount, hasSettings] = await Promise.all([
      db.exercises.count(),
      db.routines.count(),
      db.settings.get('current_settings').then(Boolean),
    ]);
    // Fast path: skip loading seedData chunk (~74KB) when already seeded.
    if (!forceRefresh && exerciseCount > 0 && routineCount > 0 && hasSettings) {
      return;
    }
    const { INITIAL_EXERCISES, INITIAL_ROUTINES, ALL_PLAN_ROUTINES } = await import('./seedData');
    await db.transaction('rw', [db.exercises, db.routines, db.weeklySchedule, db.settings, db.syncBaselines], async () => {
      // Repair missing defaults without deleting user-created records or schedules.
      const existingExercises = new Map((await db.exercises.toArray()).map(exercise => [exercise.id, exercise]));
      for (const exercise of INITIAL_EXERCISES) {
        const existing = existingExercises.get(exercise.id);
        if (!existing || forceRefresh) {
          await db.exercises.put({ ...exercise, isFavorite: existing?.isFavorite ?? exercise.isFavorite });
        }
      }
      const existingRoutines = new Set(await db.routines.toCollection().primaryKeys());
      for (const routine of [...INITIAL_ROUTINES, ...ALL_PLAN_ROUTINES]) {
        if (!existingRoutines.has(routine.id)) await db.routines.put(routine);
      }
      if (!await db.settings.get('current_settings')) await db.settings.put(DEFAULT_USER_SETTINGS);
    });
  } catch (error) {
    console.error('Failed to initialize database:', error);
    throw error;
  }
}

export async function getUserSettings(): Promise<UserSettings> {
  let settings = await db.settings.get('current_settings');
  if (!settings) {
    settings = { ...DEFAULT_USER_SETTINGS };
    await db.settings.put(settings);
  } else {
    let needsUpdate = false;
    if (!settings.todayPreferences) {
      settings = {
        ...settings,
        todayPreferences: DEFAULT_USER_SETTINGS.todayPreferences,
      };
      needsUpdate = true;
    }
    if (!settings.enabledSpaces || settings.enabledSpaces.length === 0) {
      settings = {
        ...settings,
        enabledSpaces: DEFAULT_USER_SETTINGS.enabledSpaces,
      };
      needsUpdate = true;
    } else if (typeof workspaceStorage !== 'undefined') {
      try {
        const migratedKey = 'lifeos_finance_space_migrated_v1';
        if (!workspaceStorage.getItem(migratedKey)) {
          if (!settings.enabledSpaces.includes('finance')) {
            settings = {
              ...settings,
              enabledSpaces: [...settings.enabledSpaces, 'finance'],
            };
            needsUpdate = true;
          }
          workspaceStorage.setItem(migratedKey, '1');
        }
        const marsaMigratedKey = 'lifeos_marsa_space_migrated_v1';
        if (!workspaceStorage.getItem(marsaMigratedKey)) {
          const currentSpaces = settings.enabledSpaces ?? [];
          if (!currentSpaces.includes('marsa')) {
            settings = {
              ...settings,
              enabledSpaces: [...currentSpaces, 'marsa'],
            };
            needsUpdate = true;
          }
          workspaceStorage.setItem(marsaMigratedKey, '1');
        }
      } catch {
        // ignore storage errors
      }
    }
    if (needsUpdate) {
      await db.settings.put(settings);
    }
  }
  return settings;
}

export async function updateUserSettings(partial: Partial<UserSettings>): Promise<UserSettings> {
  const current = await getUserSettings();
  const updated = { ...current, ...partial };
  await db.settings.put(updated);

  syncSettingsInBackground(updated);

  if (partial.todayPreferences && typeof workspaceStorage !== 'undefined') {
    try {
      workspaceStorage.setItem('routine_today_preferences', JSON.stringify(partial.todayPreferences));
    } catch {
      // ignore
    }
  }

  return updated;
}

export function syncSettingsInBackground(settings: UserSettings): void {
  // Keep cloud imports out of database initialization.
  void import('./settingsSync').then(module => module.syncSettingsInBackground(settings))
    .catch(error => console.warn('Settings sync could not start:', error));
}
