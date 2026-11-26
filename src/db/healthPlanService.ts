import { db, type RoutineDatabase } from './database';
import { CURRENT_WORKSPACE, workspaceGuard, workspaceStorage } from './workspaceScope';
import { SYNC_ENTITIES, entityKey, syncFingerprint } from './syncEntities';
import {
  Exercise,
  ExercisePrescription,
  OccurrenceOverride,
  PlanEnrollment,
  Routine,
  SessionExerciseItem,
  WorkoutLog,
  WorkoutOccurrence,
  WorkoutPlanSession,
  WorkoutPlanWeek,
  WorkoutScheduleEntry,
} from '../types';
import { FOUR_WEEK_PLAN } from './seeds/fourWeekPlan';
import { getLocalDateString, getTodayDayOfWeek, parseLocalDate } from '../utils/dateUtils';

export const FOUR_WEEK_TEMPLATE_PLAN_ID = 'plan-four-week-back';
const MIGRATION_STORAGE_KEY = 'health_migrated_weekly_schedule_v1';

const ownerId = () => (CURRENT_WORKSPACE === 'guest' ? null : CURRENT_WORKSPACE.slice(5));

function assertCurrent(database: RoutineDatabase) {
  if (database === db && CURRENT_WORKSPACE !== 'guest') {
    workspaceGuard.assertAccount(CURRENT_WORKSPACE.slice(5));
  }
}

async function queueSyncEntity(
  database: RoutineDatabase,
  cloudTable: 'custom_routines' | 'workout_schedules' | 'workout_logs',
  row: Record<string, unknown>,
  action: 'upsert' | 'delete',
  owner: string | null = ownerId()
) {
  if (!owner) return;
  const entity = SYNC_ENTITIES.find((item) => item.cloud === cloudTable);
  if (!entity) return;
  if (entity.include && !entity.include(row)) return;
  const payload = entity.toCloud(owner, row);
  const id = String(payload.id);
  const key = entityKey(cloudTable, id);
  if (!(await database.syncBaselines.get(key))) {
    await database.syncBaselines.put({
      key,
      table: cloudTable,
      entityId: id,
      localKey: entity.localKey(row),
      revision: 0,
      deleted: false,
      fingerprint: syncFingerprint(payload),
    });
  }
  await database.pendingSync.where('[userId+table+entityId]').equals([owner, cloudTable, id]).delete();
  await database.pendingSync.add({
    table: cloudTable,
    entityId: id,
    userId: owner,
    action,
    data: action === 'upsert' ? payload : null,
    timestamp: new Date().toISOString(),
    retryCount: 0,
    status: 'pending',
  });
}

/**
 * Converts a legacy prescription or exerciseId into a normalized `SessionExerciseItem`
 * with its own independent `itemId` and single-mode ('duration' | 'reps') configuration.
 */
export function buildSessionItemFromPrescription(
  routineId: string,
  index: number,
  prescription: ExercisePrescription,
  fallbackExercise?: Exercise
): SessionExerciseItem {
  const hasReps = prescription.reps !== undefined && prescription.reps > 0 && !prescription.durationSeconds;
  const mode: 'duration' | 'reps' = hasReps ? 'reps' : 'duration';
  return {
    itemId: `${routineId}-item-${index}-${prescription.exerciseId}`,
    exerciseId: prescription.exerciseId,
    sets: Math.max(1, prescription.sets || 1),
    mode,
    reps: mode === 'reps' ? (prescription.reps ?? fallbackExercise?.reps ?? 10) : undefined,
    durationSeconds:
      mode === 'duration'
        ? (prescription.durationSeconds ?? fallbackExercise?.durationSeconds ?? 45)
        : undefined,
    holdSeconds: prescription.holdSeconds,
    restSeconds: prescription.restSeconds ?? fallbackExercise?.restAfterSeconds ?? 15,
    sides: prescription.sides ?? 'none',
    notes: prescription.notes,
  };
}

export function ensurePlanStructure(
  routine: Routine,
  exerciseMapOrList?: Map<string, Exercise> | Exercise[]
): Routine {
  const exerciseMap: Map<string, Exercise> | undefined = Array.isArray(exerciseMapOrList)
    ? new Map(exerciseMapOrList.map((e) => [e.id, e]))
    : exerciseMapOrList;
  if (routine.sessions && routine.sessions.length > 0) {
    const normalizedSessions: WorkoutPlanSession[] = routine.sessions.map((s, sIdx) => ({
      ...s,
      id: s.id || `${routine.id}-session-${sIdx + 1}`,
      name: s.name?.trim() || (routine.sessions!.length === 1 ? routine.name : `جلسة ${sIdx + 1}`),
      items: (s.items || []).map((item, idx) => {
        const mode: 'duration' | 'reps' = item.mode === 'reps' ? 'reps' : 'duration';
        return {
          itemId: item.itemId || `${s.id || routine.id}-item-${idx}-${item.exerciseId}`,
          exerciseId: item.exerciseId,
          sets: Math.max(1, Number(item.sets) || 1),
          mode,
          reps: mode === 'reps' ? Math.max(1, Number(item.reps) || 10) : undefined,
          durationSeconds: mode === 'duration' ? Math.max(5, Number(item.durationSeconds) || 45) : undefined,
          holdSeconds: item.holdSeconds,
          restSeconds: Math.max(0, Number(item.restSeconds ?? 15)),
          sides: item.sides || 'none',
          notes: item.notes?.trim() || undefined,
        };
      }),
      estimatedMinutes: s.estimatedMinutes || routine.totalEstimatedMinutes || 10,
    }));

    const firstSession = normalizedSessions[0];
    const allExerciseIds = firstSession.items.map((i) => i.exerciseId);
    return {
      ...routine,
      exerciseIds: allExerciseIds.length > 0 ? allExerciseIds : routine.exerciseIds,
      sessions: normalizedSessions,
    };
  }

  // Convert legacy routine (prescriptions or exerciseIds + customExerciseConfigs) into a single-session plan
  const items: SessionExerciseItem[] = [];
  if (routine.prescriptions && routine.prescriptions.length > 0) {
    routine.prescriptions.forEach((p, idx) => {
      items.push(buildSessionItemFromPrescription(routine.id, idx, p, exerciseMap?.get(p.exerciseId)));
    });
  } else {
    (routine.exerciseIds || []).forEach((exId, idx) => {
      const cfg = routine.customExerciseConfigs?.[exId];
      const ex = exerciseMap?.get(exId);
      const hasReps = cfg?.reps !== undefined && cfg.reps > 0 && cfg?.durationSeconds === undefined;
      const mode: 'duration' | 'reps' = hasReps ? 'reps' : 'duration';
      items.push({
        itemId: `${routine.id}-item-${idx}-${exId}`,
        exerciseId: exId,
        sets: 1,
        mode,
        reps: mode === 'reps' ? (cfg?.reps ?? ex?.reps ?? 10) : undefined,
        durationSeconds: mode === 'duration' ? (cfg?.durationSeconds ?? ex?.durationSeconds ?? 45) : undefined,
        restSeconds: cfg?.restAfterSeconds ?? ex?.restAfterSeconds ?? 15,
        sides: 'none',
      });
    });
  }

  const defaultSession: WorkoutPlanSession = {
    id: `${routine.id}-session-1`,
    name: routine.name || 'الجلسة الرئيسية',
    description: routine.description,
    estimatedMinutes: routine.totalEstimatedMinutes || Math.max(5, items.length * 3),
    items,
    weekNumber: routine.weekNumber,
    sessionCode: routine.sessionCode,
  };

  return {
    ...routine,
    sessions: [defaultSession],
  };
}

export function buildFourWeekTemplatePlan(
  exerciseMapOrList?: Map<string, Exercise> | Exercise[]
): Routine {
  const exerciseMap: Map<string, Exercise> | undefined = Array.isArray(exerciseMapOrList)
    ? new Map(exerciseMapOrList.map((e) => [e.id, e]))
    : exerciseMapOrList;
  const weeks: WorkoutPlanWeek[] = FOUR_WEEK_PLAN.map((w) => ({
    weekNumber: w.weekNumber,
    title: w.title,
    description: w.description,
    focus: w.focus,
    sessions: w.sessions.map((s) => ({
      id: s.id,
      name: s.title,
      description: s.description,
      estimatedMinutes: s.estimatedMinutes,
      weekNumber: w.weekNumber,
      sessionCode: s.sessionCode,
      routineId: s.routineId,
      items: s.prescriptions.map((p, idx) =>
        buildSessionItemFromPrescription(s.routineId, idx, p, exerciseMap?.get(p.exerciseId))
      ),
    })),
  }));

  const week1Sessions = weeks[0]?.sessions ?? [];
  const firstSessionItems = week1Sessions[0]?.items ?? [];

  return {
    id: FOUR_WEEK_TEMPLATE_PLAN_ID,
    name: 'خطة الظهر (4 أسابيع - قالب اختياري)',
    description: 'برنامج تدريجي مقسم إلى 4 أسابيع (4 جلسات أسبوعياً A-D) قابل للتفعيل أو النسخ والتعديل حسب حاجتك.',
    healthGoal: 'مرونة وتقوية تدريجية للظهر والجذع',
    exerciseIds: firstSessionItems.map((i) => i.exerciseId),
    totalEstimatedMinutes: 20,
    level: 'gentle',
    tag: 'قالب متعدد الأسابيع',
    isDefault: true,
    isTemplate: true,
    painTrackingEnabled: true,
    sessions: week1Sessions,
    weeks,
  };
}

/**
 * Idempotent migration of legacy routines and `weeklySchedule` into the unified model.
 * - Normalizes routines into session-based plans without altering their IDs.
 * - Ensures the optional 4-week template plan exists.
 * - Migrates `weeklySchedule` entries into `workoutSchedules` without inventing a fake start date,
 *   deduplicating identical entries and flagging direct conflicts (`conflictReview: true`) without losing either.
 */
export async function migrateLegacyHealthData(database: RoutineDatabase = db): Promise<void> {
  await database.transaction(
    'rw',
    [database.exercises, database.routines, database.weeklySchedule, database.workoutSchedules],
    async () => {
      const exercises = await database.exercises.toArray();
      const exerciseMap = new Map(exercises.map((e) => [e.id, e]));

      // 1. Ensure 4-week template plan exists as an optional template
      const existingFourWeek = await database.routines.get(FOUR_WEEK_TEMPLATE_PLAN_ID);
      if (!existingFourWeek) {
        await database.routines.put(buildFourWeekTemplatePlan(exerciseMap));
      }

      // 2. Ensure all routines have normalized `sessions`
      const routines = await database.routines.toArray();
      for (const routine of routines) {
        if (!routine.sessions || routine.sessions.length === 0) {
          const normalized = ensurePlanStructure(routine, exerciseMap);
          await database.routines.put(normalized);
        }
      }

      // 3. Migrate legacy `weeklySchedule` rows into `workoutSchedules` idempotently
      const legacyItems = await database.weeklySchedule.toArray();
      if (legacyItems.length === 0) return;

      let migratedMap: Record<string, string> = {};
      try {
        const raw = workspaceStorage.getItem(MIGRATION_STORAGE_KEY);
        if (raw) migratedMap = JSON.parse(raw);
      } catch {
        migratedMap = {};
      }

      const existingSchedules = await database.workoutSchedules.toArray();
      let mapUpdated = false;

      for (const item of legacyItems) {
        const fp = JSON.stringify({
          dayOfWeek: item.dayOfWeek,
          routineId: item.routineId,
          isRestDay: Boolean(item.isRestDay),
          restReason: item.restReason || '',
          sessionCode: item.sessionCode || '',
          weekNumber: item.weekNumber || 0,
        });

        const dayKey = String(item.dayOfWeek);
        const sameDayEntries = existingSchedules.filter((s) => s.dayOfWeek === item.dayOfWeek);

        if (item.routineId) {
          const legacyId = `legacy-ws-day-${item.dayOfWeek}-${item.routineId}`;
          const alreadyHasSameRoutine = sameDayEntries.some(
            (s) => s.id === legacyId || (s.routineId === item.routineId && !s.isRestDay)
          );

          if (alreadyHasSameRoutine) {
            if (migratedMap[dayKey] !== fp) {
              migratedMap[dayKey] = fp;
              mapUpdated = true;
            }
            continue;
          }

          // If this exact legacy state was already migrated and the user later deleted/edited it, do not resurrect it.
          if (migratedMap[dayKey] === fp) {
            continue;
          }

          const routine = await database.routines.get(item.routineId);
          const conflictingWorkoutEntries = sameDayEntries.filter(
            (s) => !s.isRestDay && s.routineId && s.routineId !== item.routineId && !s.migratedFromLegacy
          );
          const hasConflict = conflictingWorkoutEntries.length > 0;

          if (hasConflict) {
            for (const conflictEntry of conflictingWorkoutEntries) {
              if (!conflictEntry.conflictReview) {
                conflictEntry.conflictReview = true;
                await database.workoutSchedules.put(conflictEntry);
              }
            }
          }

          const migratedEntry: WorkoutScheduleEntry = {
            id: legacyId,
            dayOfWeek: item.dayOfWeek,
            routineId: item.routineId,
            scheduledTime: '', // No fake time assumed for legacy weekly schedule
            sessionLabel: routine?.name || (item.sessionCode ? `جلسة ${item.sessionCode}` : undefined),
            durationMinutes: routine?.totalEstimatedMinutes || 15,
            isEnabled: true,
            weekNumber: item.weekNumber,
            sessionCode: item.sessionCode,
            migratedFromLegacy: true,
            conflictReview: hasConflict ? true : undefined,
          };

          await database.workoutSchedules.put(migratedEntry);
          existingSchedules.push(migratedEntry);
          migratedMap[dayKey] = fp;
          mapUpdated = true;
        } else if (item.isRestDay) {
          const legacyRestId = `legacy-ws-rest-${item.dayOfWeek}`;
          if (migratedMap[dayKey] === fp || sameDayEntries.length > 0) {
            if (migratedMap[dayKey] !== fp) {
              migratedMap[dayKey] = fp;
              mapUpdated = true;
            }
            continue;
          }

          const restEntry: WorkoutScheduleEntry = {
            id: legacyRestId,
            dayOfWeek: item.dayOfWeek,
            routineId: '',
            scheduledTime: '',
            sessionLabel: 'يوم راحة مخطط',
            durationMinutes: 0,
            isEnabled: true,
            isRestDay: true,
            restReason: item.restReason || 'يوم راحة مخطط',
            migratedFromLegacy: true,
          };

          await database.workoutSchedules.put(restEntry);
          existingSchedules.push(restEntry);
          migratedMap[dayKey] = fp;
          mapUpdated = true;
        }
      }

      if (mapUpdated) {
        try {
          workspaceStorage.setItem(MIGRATION_STORAGE_KEY, JSON.stringify(migratedMap));
        } catch {
          // ignore storage quota errors
        }
      }
    }
  );
}

export interface SaveWorkoutPlanInput {
  id?: string;
  name: string;
  description?: string;
  healthGoal?: string;
  level?: 'gentle' | 'moderate' | 'deep';
  tag?: string;
  painTrackingEnabled?: boolean;
  isTemplate?: boolean;
  exerciseIds?: string[];
  sessions?: WorkoutPlanSession[];
  weeks?: WorkoutPlanWeek[];
  enrollment?: PlanEnrollment;
}

/**
 * Saves a custom or edited workout plan (`Routine`) without mutating library exercises
 * or other plans. Supports single-session and multi-session plans and duplicate exercises
 * with independent `itemId` configurations.
 */
export async function saveWorkoutPlan(
  inputOrDb: SaveWorkoutPlanInput | RoutineDatabase,
  dbOrInput: RoutineDatabase | SaveWorkoutPlanInput = db,
  owner: string | null = ownerId()
): Promise<Routine> {
  const isFirstDb = inputOrDb && typeof inputOrDb === 'object' && 'routines' in (inputOrDb as object);
  const database: RoutineDatabase = isFirstDb ? (inputOrDb as RoutineDatabase) : ((dbOrInput as RoutineDatabase) || db);
  const input: SaveWorkoutPlanInput = isFirstDb ? (dbOrInput as SaveWorkoutPlanInput) : (inputOrDb as SaveWorkoutPlanInput);

  const name = (input.name || '').trim();
  if (!name) {
    throw new Error('اسم الخطة مطلوب.');
  }

  const rawSessions: Array<Partial<WorkoutPlanSession> & { items: SessionExerciseItem[] }> = (input.sessions && input.sessions.length > 0)
    ? input.sessions
    : (input.exerciseIds && input.exerciseIds.length > 0)
      ? [{
          id: `session-1-${Date.now()}`,
          name: 'الجلسة الرئيسية',
          items: input.exerciseIds.map((exId: string, idx: number) => ({
            itemId: `item-${idx + 1}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            exerciseId: exId,
            sets: 1,
            mode: 'duration' as const,
            durationSeconds: 45,
            restSeconds: 15,
          })),
        }]
      : [];

  const normalizedSessions: WorkoutPlanSession[] = rawSessions.map((session, sIdx: number) => {
    const sessionId = session.id?.trim() || `session-${sIdx + 1}-${Date.now()}`;
    const items: SessionExerciseItem[] = (session.items || []).map((item: SessionExerciseItem, idx: number) => {
      const mode: 'duration' | 'reps' = item.mode === 'reps' ? 'reps' : 'duration';
      return {
        itemId: item.itemId?.trim() || `${sessionId}-item-${idx + 1}-${Math.random().toString(36).slice(2, 7)}`,
        exerciseId: item.exerciseId,
        sets: Math.max(1, Number(item.sets) || 1),
        mode,
        reps: mode === 'reps' ? Math.max(1, Number(item.reps) || 10) : undefined,
        durationSeconds: mode === 'duration' ? Math.max(5, Number(item.durationSeconds) || 45) : undefined,
        holdSeconds: item.holdSeconds ? Math.max(1, Number(item.holdSeconds)) : undefined,
        restSeconds: Math.max(0, Number(item.restSeconds ?? 15)),
        sides: item.sides === 'each' ? 'each' : 'none',
        notes: item.notes?.trim() || undefined,
      };
    });

    const totalSec = items.reduce((sum, item) => {
      const workSec = item.mode === 'duration' ? (item.durationSeconds || 45) : (item.reps || 10) * 4;
      const sideFactor = item.sides === 'each' ? 2 : 1;
      return sum + item.sets * (workSec * sideFactor + (item.restSeconds ?? 15));
    }, 0);

    return {
      id: sessionId,
      name: (session.name || '').trim() || (rawSessions.length === 1 ? name : `جلسة ${sIdx + 1}`),
      description: session.description?.trim() || undefined,
      estimatedMinutes: session.estimatedMinutes || Math.max(1, Math.ceil(totalSec / 60)),
      items,
      weekNumber: session.weekNumber,
      sessionCode: session.sessionCode,
      routineId: session.routineId,
    };
  });

  const totalItemsCount = normalizedSessions.reduce((sum, s) => sum + s.items.length, 0);
  if (totalItemsCount === 0) {
    throw new Error('اختر تمريناً واحداً على الأقل لحفظ الخطة.');
  }

  const firstSession = normalizedSessions[0];
  const exerciseIds = firstSession.items.map((i) => i.exerciseId);
  const prescriptions: ExercisePrescription[] = firstSession.items.map((item) => ({
    exerciseId: item.exerciseId,
    sets: item.sets,
    reps: item.mode === 'reps' ? item.reps : undefined,
    durationSeconds: item.mode === 'duration' ? item.durationSeconds : undefined,
    holdSeconds: item.holdSeconds,
    restSeconds: item.restSeconds,
    sides: item.sides,
    notes: item.notes,
  }));

  const customExerciseConfigs: Routine['customExerciseConfigs'] = {};
  for (const item of firstSession.items) {
    customExerciseConfigs[item.exerciseId] = {
      durationSeconds: item.mode === 'duration' ? item.durationSeconds : undefined,
      reps: item.mode === 'reps' ? item.reps : undefined,
      restAfterSeconds: item.restSeconds,
    };
  }

  const now = new Date().toISOString();
  const existing = input.id ? await database.routines.get(input.id) : undefined;
  const id = existing?.id || input.id || `plan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const saved: Routine = {
    ...(existing || {}),
    id,
    name,
    description: (input.description ?? existing?.description ?? '').trim(),
    healthGoal: (input.healthGoal ?? existing?.healthGoal)?.trim() || undefined,
    exerciseIds,
    totalEstimatedMinutes: firstSession.estimatedMinutes,
    level: input.level || existing?.level || 'gentle',
    tag: input.tag || existing?.tag || 'خطة مخصصة',
    isCustom: true,
    isDefault: existing?.isDefault ?? false,
    isTemplate: input.isTemplate ?? existing?.isTemplate ?? false,
    isArchived: existing?.isArchived ?? false,
    painTrackingEnabled: input.painTrackingEnabled ?? existing?.painTrackingEnabled ?? false,
    prescriptions,
    customExerciseConfigs,
    sessions: normalizedSessions,
    weeks: input.weeks ?? existing?.weeks,
    enrollment: input.enrollment ?? existing?.enrollment,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  await database.transaction('rw', [database.routines, database.pendingSync, database.syncBaselines], async () => {
    assertCurrent(database);
    await database.routines.put(saved);
    await queueSyncEntity(database, 'custom_routines', saved as unknown as Record<string, unknown>, 'upsert', owner);
  });

  return saved;
}

/**
 * Duplicates an existing plan or template into a brand-new independent user plan.
 */
export async function duplicateWorkoutPlan(
  sourcePlanIdOrDb: string | RoutineDatabase,
  newNameOrPlanId?: string,
  databaseOrNewName: RoutineDatabase | string = db,
  ownerParam: string | null = ownerId()
): Promise<Routine> {
  let database: RoutineDatabase = db;
  let sourcePlanId: string;
  let newName: string | undefined;

  if (typeof sourcePlanIdOrDb === 'object' && sourcePlanIdOrDb !== null && 'routines' in sourcePlanIdOrDb) {
    database = sourcePlanIdOrDb;
    sourcePlanId = newNameOrPlanId!;
    newName = typeof databaseOrNewName === 'string' ? databaseOrNewName : undefined;
  } else {
    sourcePlanId = sourcePlanIdOrDb;
    newName = newNameOrPlanId;
    if (typeof databaseOrNewName === 'object' && databaseOrNewName !== null && 'routines' in databaseOrNewName) {
      database = databaseOrNewName;
    }
  }

  const owner = ownerParam || ownerId();
  const source = await database.routines.get(sourcePlanId);
  if (!source) throw new Error('الخطة المطلوب نسخها غير موجودة.');
  const exercises = await database.exercises.toArray();
  const normalized = ensurePlanStructure(source, new Map(exercises.map((e) => [e.id, e])));
  const newId = `plan-copy-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const clonedSessions: WorkoutPlanSession[] = (normalized.sessions || []).map((s, sIdx) => ({
    ...s,
    id: `${newId}-session-${sIdx + 1}`,
    items: s.items.map((item, iIdx) => ({
      ...item,
      itemId: `${newId}-s${sIdx + 1}-item-${iIdx + 1}`,
    })),
  }));

  const clonedWeeks: WorkoutPlanWeek[] | undefined = normalized.weeks?.map((w) => ({
    ...w,
    sessions: w.sessions.map((s, sIdx) => ({
      ...s,
      id: `${newId}-w${w.weekNumber}-s${sIdx + 1}`,
      items: s.items.map((item, iIdx) => ({
        ...item,
        itemId: `${newId}-w${w.weekNumber}-s${sIdx + 1}-item-${iIdx + 1}`,
      })),
    })),
  }));

  return saveWorkoutPlan(
    {
      id: newId,
      name: (newName || `${source.name} (نسخة خاصة)`).trim(),
      description: source.description,
      healthGoal: source.healthGoal,
      level: source.level,
      tag: 'خطة مخصصة',
      painTrackingEnabled: source.painTrackingEnabled,
      isTemplate: false,
      sessions: clonedSessions,
      weeks: clonedWeeks,
    },
    database,
    owner
  );
}

export async function archiveWorkoutPlan(
  planIdOrDb: string | RoutineDatabase,
  archivedOrPlanId?: boolean | string,
  databaseOrArchived: RoutineDatabase | boolean = db,
  ownerParam: string | null = ownerId()
): Promise<Routine> {
  let database: RoutineDatabase = db;
  let planId: string;
  let archived: boolean = true;

  if (typeof planIdOrDb === 'object' && planIdOrDb !== null && 'routines' in planIdOrDb) {
    database = planIdOrDb;
    planId = archivedOrPlanId as string;
    archived = typeof databaseOrArchived === 'boolean' ? databaseOrArchived : true;
  } else {
    planId = planIdOrDb;
    archived = typeof archivedOrPlanId === 'boolean' ? archivedOrPlanId : true;
    if (typeof databaseOrArchived === 'object' && databaseOrArchived !== null && 'routines' in databaseOrArchived) {
      database = databaseOrArchived;
    }
  }

  const owner = ownerParam || ownerId();
  let updatedRoutine: Routine | null = null;
  await database.transaction(
    'rw',
    [database.routines, database.workoutSchedules, database.pendingSync, database.syncBaselines],
    async () => {
      assertCurrent(database);
      const routine = await database.routines.get(planId);
      if (!routine) throw new Error('الخطة غير موجودة.');
      updatedRoutine = {
        ...routine,
        isArchived: archived,
        isCustom: true,
        updatedAt: new Date().toISOString(),
      };
      await database.routines.put(updatedRoutine);
      await queueSyncEntity(database, 'custom_routines', updatedRoutine as unknown as Record<string, unknown>, 'upsert', owner);

      if (archived) {
        const schedules = await database.workoutSchedules.toArray();
        for (const s of schedules) {
          if (s.routineId === planId && s.isEnabled) {
            const disabled = { ...s, isEnabled: false };
            await database.workoutSchedules.put(disabled);
            await queueSyncEntity(database, 'workout_schedules', disabled as unknown as Record<string, unknown>, 'upsert', owner);
          }
        }
      }
    }
  );
  return updatedRoutine!;
}

export async function deleteWorkoutPlanWithOptions(
  planIdOrDb: string | RoutineDatabase,
  modeOrPlanId: 'archive' | 'delete_keep_history' | 'delete-keep-history' | string = 'delete_keep_history',
  databaseOrMode: RoutineDatabase | 'archive' | 'delete_keep_history' | 'delete-keep-history' = db,
  ownerParam: string | null = ownerId()
): Promise<void> {
  let database: RoutineDatabase = db;
  let planId: string;
  let mode: 'archive' | 'delete_keep_history' = 'delete_keep_history';

  if (typeof planIdOrDb === 'object' && planIdOrDb !== null && 'routines' in planIdOrDb) {
    database = planIdOrDb;
    planId = modeOrPlanId as string;
    const rawMode = typeof databaseOrMode === 'string' ? databaseOrMode : 'delete_keep_history';
    mode = rawMode === 'archive' ? 'archive' : 'delete_keep_history';
  } else {
    planId = planIdOrDb;
    const rawMode = typeof modeOrPlanId === 'string' ? modeOrPlanId : 'delete_keep_history';
    mode = rawMode === 'archive' ? 'archive' : 'delete_keep_history';
    if (typeof databaseOrMode === 'object' && databaseOrMode !== null && 'routines' in databaseOrMode) {
      database = databaseOrMode;
    }
  }

  const owner = ownerParam || ownerId();
  if (mode === 'archive') {
    await archiveWorkoutPlan(planId, true, database, owner);
    return;
  }

  await database.transaction(
    'rw',
    [database.routines, database.workoutSchedules, database.pendingSync, database.syncBaselines],
    async () => {
      assertCurrent(database);
      const existing = await database.routines.get(planId);
      const schedules = await database.workoutSchedules.toArray();
      for (const s of schedules) {
        if (s.routineId === planId) {
          await queueSyncEntity(database, 'workout_schedules', s as unknown as Record<string, unknown>, 'delete', owner);
          await database.workoutSchedules.delete(s.id);
        }
      }
      if (existing) {
        if (existing.isDefault || existing.isTemplate) {
          const archived: Routine = { ...existing, isArchived: true, isCustom: true, updatedAt: new Date().toISOString() };
          await database.routines.put(archived);
          await queueSyncEntity(database, 'custom_routines', archived as unknown as Record<string, unknown>, 'upsert', owner);
        } else {
          await queueSyncEntity(database, 'custom_routines', existing as unknown as Record<string, unknown>, 'delete', owner);
          await database.routines.delete(planId);
        }
      }
    }
  );
}

export interface ScheduleDurationPreview {
  startDate: string;
  endDate: string;
  lastSessionDate: string | null;
  lastScheduledSessionDate: string | null;
  totalPlannedSessions: number;
  totalScheduledSessions: number;
}

export function computeScheduleDurationPreview(
  startDateOrParams: string | {
    startDate: string;
    durationValue?: number;
    durationUnit?: 'days' | 'weeks';
    durationWeeks?: number;
    endDate?: string;
    scheduledDaysOfWeek: number[];
  },
  options?: { durationWeeks?: number; endDate?: string },
  scheduledDaysOfWeekParam?: number[]
): ScheduleDurationPreview {
  let startDateStr: string;
  let endDateOption: string | undefined;
  let durationWeeksOption: number | undefined;
  let days: number[];

  if (typeof startDateOrParams === 'object') {
    startDateStr = startDateOrParams.startDate;
    days = startDateOrParams.scheduledDaysOfWeek || [];
    endDateOption = startDateOrParams.endDate;
    if (startDateOrParams.durationUnit === 'days') {
      durationWeeksOption = Math.max(1, Math.ceil((startDateOrParams.durationValue || 7) / 7));
    } else {
      durationWeeksOption = startDateOrParams.durationValue || startDateOrParams.durationWeeks || 4;
    }
  } else {
    startDateStr = startDateOrParams;
    endDateOption = options?.endDate;
    durationWeeksOption = options?.durationWeeks;
    days = scheduledDaysOfWeekParam || [];
  }

  const start = parseLocalDate(startDateStr);
  let end: Date;
  if (endDateOption && /^\d{4}-\d{2}-\d{2}$/.test(endDateOption)) {
    end = parseLocalDate(endDateOption);
  } else {
    const weeks = Math.max(1, Number(durationWeeksOption) || 1);
    end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + weeks * 7 - 1);
  }

  const endDateStr = getLocalDateString(end);
  const daysSet = new Set(days);
  let lastSessionDate: string | null = null;
  let totalPlannedSessions = 0;

  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  while (cursor <= end) {
    const dow = cursor.getDay();
    if (daysSet.has(dow)) {
      lastSessionDate = getLocalDateString(cursor);
      totalPlannedSessions++;
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return {
    startDate: startDateStr,
    endDate: endDateStr,
    lastSessionDate,
    lastScheduledSessionDate: lastSessionDate,
    totalPlannedSessions,
    totalScheduledSessions: totalPlannedSessions,
  };
}

export function isDateWithinPausePeriods(
  enrollment: PlanEnrollment | undefined,
  dateStr: string
): boolean {
  if (!enrollment) return false;
  for (const p of enrollment.pausePeriods || []) {
    if (dateStr >= p.pausedAt && (!p.resumedAt || dateStr < p.resumedAt)) {
      return true;
    }
  }
  if (enrollment.status === 'paused' && enrollment.pausedAt && dateStr >= enrollment.pausedAt) {
    return true;
  }
  return false;
}

export async function startPlanEnrollment(
  planIdOrDb: string | RoutineDatabase,
  optionsOrPlanId?: {
    startDate?: string;
    durationWeeks?: number;
    endDate?: string;
  } | string,
  databaseOrDate?: RoutineDatabase | string,
  ownerParam: string | null = ownerId()
): Promise<PlanEnrollment> {
  let database: RoutineDatabase = db;
  let planId: string;
  let options: { startDate?: string; durationWeeks?: number; endDate?: string } | undefined;

  if (typeof planIdOrDb === 'object' && planIdOrDb !== null && 'routines' in planIdOrDb) {
    database = planIdOrDb;
    planId = optionsOrPlanId as string;
    if (typeof databaseOrDate === 'string') {
      options = { startDate: databaseOrDate };
    }
  } else {
    planId = planIdOrDb;
    if (typeof optionsOrPlanId === 'object') {
      options = optionsOrPlanId;
    } else if (typeof optionsOrPlanId === 'string') {
      options = { startDate: optionsOrPlanId };
    }
    if (typeof databaseOrDate === 'object' && databaseOrDate !== null && 'routines' in databaseOrDate) {
      database = databaseOrDate;
    }
  }

  const owner = ownerParam || ownerId();
  const startDate = options?.startDate || getLocalDateString();
  let endDate = options?.endDate;
  if (!endDate && options?.durationWeeks && options.durationWeeks > 0) {
    const start = parseLocalDate(startDate);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + options.durationWeeks * 7 - 1);
    endDate = getLocalDateString(end);
  }

  const enrollment: PlanEnrollment = {
    enrollmentId: `enroll-${planId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    status: 'active',
    startedAt: new Date().toISOString(),
    startDate,
    endDate,
    durationWeeks: options?.durationWeeks,
    currentWeekNumber: 1,
    pausePeriods: [],
  };

  await database.transaction(
    'rw',
    [database.routines, database.workoutSchedules, database.pendingSync, database.syncBaselines],
    async () => {
      assertCurrent(database);
      const routine = await database.routines.get(planId);
      if (!routine) throw new Error('الخطة غير موجودة.');
      const updatedRoutine: Routine = {
        ...routine,
        isCustom: true,
        enrollment,
        updatedAt: new Date().toISOString(),
      };
      await database.routines.put(updatedRoutine);
      await queueSyncEntity(database, 'custom_routines', updatedRoutine as unknown as Record<string, unknown>, 'upsert', owner);

      const schedules = await database.workoutSchedules.toArray();
      for (const s of schedules) {
        if (s.routineId === planId) {
          const updatedSched: WorkoutScheduleEntry = {
            ...s,
            enrollmentId: enrollment.enrollmentId,
            // First activation must preserve the independently configured slot boundaries.
            // Restarting an existing enrollment deliberately starts a fresh cycle.
            startDate: routine.enrollment ? startDate : (s.startDate ?? startDate),
            endDate: routine.enrollment ? endDate : (s.endDate ?? endDate),
            durationWeeks: routine.enrollment ? options?.durationWeeks : (s.durationWeeks ?? options?.durationWeeks),
            overrides: routine.enrollment ? [] : s.overrides,
          };
          await database.workoutSchedules.put(updatedSched);
          await queueSyncEntity(database, 'workout_schedules', updatedSched as unknown as Record<string, unknown>, 'upsert', owner);
        }
      }
    }
  );

  return enrollment;
}

export interface ScheduleWorkoutSessionInput {
  planId: string;
  sessionId: string;
  days: number[];
  scheduledTime?: string;
  startDate: string;
  duration?: { value: number; unit: 'days' | 'weeks' };
}

/** Save all selected weekdays atomically, without restarting or resuming the plan. */
export async function scheduleWorkoutSession(
  input: ScheduleWorkoutSessionInput,
  database: RoutineDatabase = db,
  owner: string | null = ownerId()
): Promise<WorkoutScheduleEntry[]> {
  const days = [...new Set(input.days)];
  if (!days.length || days.some(day => !Number.isInteger(day) || day < 0 || day > 6)) {
    throw new Error('اختر أيامًا صحيحة للجدول.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startDate) || getLocalDateString(parseLocalDate(input.startDate)) !== input.startDate) {
    throw new Error('تاريخ البداية غير صحيح.');
  }
  const time = input.scheduledTime?.trim() || '';
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('وقت الجلسة غير صحيح.');
  if (input.duration && (!Number.isInteger(input.duration.value) || input.duration.value < 1 || input.duration.value > 365 || !['days', 'weeks'].includes(input.duration.unit))) {
    throw new Error('أدخل مدة صحيحة من ١ إلى ٣٦٥.');
  }
  const preview = input.duration ? computeScheduleDurationPreview({
    startDate: input.startDate,
    durationValue: input.duration.value,
    durationUnit: input.duration.unit,
    scheduledDaysOfWeek: days,
  }) : null;
  if (preview && preview.totalScheduledSessions === 0) throw new Error('لا توجد جلسات في الأيام والمدة المختارة.');

  return database.transaction('rw', [database.exercises, database.routines, database.workoutSchedules, database.pendingSync, database.syncBaselines], async () => {
    assertCurrent(database);
    const storedPlan = await database.routines.get(input.planId);
    if (!storedPlan || storedPlan.isArchived) throw new Error('الخطة غير متاحة للجدولة.');
    const plan = ensurePlanStructure(storedPlan, await database.exercises.toArray());
    const session = plan.sessions?.find(item => item.id === input.sessionId);
    if (!session?.items.length) throw new Error('اختر جلسة تحتوي على تمارين.');
    if (plan.enrollment?.status === 'completed') throw new Error('ابدأ دورة جديدة للخطة قبل إضافة مواعيد.');
    const enrollment = plan.enrollment ?? await startPlanEnrollment(plan.id, { startDate: input.startDate }, database, owner);
    const restEntries = (await database.workoutSchedules.toArray()).filter(entry => entry.isRestDay && days.includes(entry.dayOfWeek));
    for (const rest of restEntries) {
      await queueSyncEntity(database, 'workout_schedules', rest as unknown as Record<string, unknown>, 'delete', owner);
      await database.workoutSchedules.delete(rest.id);
    }
    const entries: WorkoutScheduleEntry[] = days.map(dayOfWeek => ({
      id: `ws-${crypto.randomUUID()}`,
      routineId: plan.id,
      sessionId: session.id,
      sessionName: session.name,
      sessionLabel: (plan.sessions?.length || 0) > 1 ? `${plan.name} — ${session.name}` : plan.name,
      durationMinutes: session.estimatedMinutes || plan.totalEstimatedMinutes || 15,
      dayOfWeek,
      scheduledTime: time,
      isEnabled: true,
      enrollmentId: enrollment.enrollmentId,
      startDate: input.startDate,
      endDate: preview?.endDate,
      durationWeeks: input.duration?.unit === 'weeks' ? input.duration.value : undefined,
    }));
    for (const entry of entries) {
      await database.workoutSchedules.put(entry);
      await queueSyncEntity(database, 'workout_schedules', entry as unknown as Record<string, unknown>, 'upsert', owner);
    }
    return entries;
  });
}

export async function pausePlanEnrollment(
  planIdOrDb: string | RoutineDatabase,
  pauseDateOrPlanId: string = getLocalDateString(),
  databaseOrReason?: RoutineDatabase | string,
  ownerParam: string | null = ownerId()
): Promise<PlanEnrollment> {
  let database: RoutineDatabase = db;
  let planId: string;
  let pauseDateStr: string = getLocalDateString();

  if (typeof planIdOrDb === 'object' && planIdOrDb !== null && 'routines' in planIdOrDb) {
    database = planIdOrDb;
    planId = pauseDateOrPlanId;
  } else {
    planId = planIdOrDb;
    pauseDateStr = pauseDateOrPlanId || getLocalDateString();
    if (typeof databaseOrReason === 'object' && databaseOrReason !== null && 'routines' in databaseOrReason) {
      database = databaseOrReason;
    }
  }

  const owner = ownerParam || ownerId();
  let updatedEnrollment: PlanEnrollment | null = null;
  await database.transaction('rw', [database.routines, database.pendingSync, database.syncBaselines], async () => {
    assertCurrent(database);
    const routine = await database.routines.get(planId);
    if (!routine) throw new Error('الخطة غير موجودة.');

    const existing = routine.enrollment || {
      enrollmentId: `enroll-${planId}-${Date.now()}`,
      status: 'active',
      startedAt: new Date().toISOString(),
      startDate: pauseDateStr,
      currentWeekNumber: 1,
      pausePeriods: [],
    };

    const pausePeriods = [...(existing.pausePeriods || [])];
    if (!pausePeriods.some((p) => !p.resumedAt)) {
      pausePeriods.push({ pausedAt: pauseDateStr });
    }

    updatedEnrollment = {
      ...existing,
      status: 'paused',
      pausedAt: pauseDateStr,
      pausePeriods,
    };

    const updatedRoutine: Routine = {
      ...routine,
      isCustom: true,
      enrollment: updatedEnrollment,
      updatedAt: new Date().toISOString(),
    };
    await database.routines.put(updatedRoutine);
    await queueSyncEntity(database, 'custom_routines', updatedRoutine as unknown as Record<string, unknown>, 'upsert', owner);
  });

  return updatedEnrollment!;
}

export async function resumePlanEnrollment(
  planIdOrDb: string | RoutineDatabase,
  resumeDateOrPlanId: string = getLocalDateString(),
  databaseParam: RoutineDatabase = db,
  ownerParam: string | null = ownerId()
): Promise<PlanEnrollment> {
  let database: RoutineDatabase = db;
  let planId: string;
  let resumeDateStr: string = getLocalDateString();

  if (typeof planIdOrDb === 'object' && planIdOrDb !== null && 'routines' in planIdOrDb) {
    database = planIdOrDb;
    planId = resumeDateOrPlanId;
  } else {
    planId = planIdOrDb;
    resumeDateStr = resumeDateOrPlanId || getLocalDateString();
    if (typeof databaseParam === 'object' && databaseParam !== null && 'routines' in databaseParam) {
      database = databaseParam;
    }
  }

  const owner = ownerParam || ownerId();
  let updatedEnrollment: PlanEnrollment | null = null;
  await database.transaction('rw', [database.routines, database.pendingSync, database.syncBaselines], async () => {
    assertCurrent(database);
    const routine = await database.routines.get(planId);
    if (!routine || !routine.enrollment) throw new Error('الخطة غير موجودة.');

    const pausePeriods = (routine.enrollment.pausePeriods || []).map((p) =>
      !p.resumedAt ? { ...p, resumedAt: resumeDateStr } : p
    );

    updatedEnrollment = {
      ...routine.enrollment,
      status: 'active',
      pausedAt: undefined,
      pausePeriods,
    };

    const updatedRoutine: Routine = {
      ...routine,
      isCustom: true,
      enrollment: updatedEnrollment,
      updatedAt: new Date().toISOString(),
    };
    await database.routines.put(updatedRoutine);
    await queueSyncEntity(database, 'custom_routines', updatedRoutine as unknown as Record<string, unknown>, 'upsert', owner);
  });

  return updatedEnrollment!;
}

export async function restartPlanEnrollment(
  planIdOrDb: string | RoutineDatabase,
  startDateOrPlanId: string = getLocalDateString(),
  databaseParam: RoutineDatabase = db,
  ownerParam: string | null = ownerId()
): Promise<PlanEnrollment> {
  let database: RoutineDatabase = db;
  let planId: string;
  let startDateStr: string = getLocalDateString();

  if (typeof planIdOrDb === 'object' && planIdOrDb !== null && 'routines' in planIdOrDb) {
    database = planIdOrDb;
    planId = startDateOrPlanId;
  } else {
    planId = planIdOrDb;
    startDateStr = startDateOrPlanId || getLocalDateString();
    if (typeof databaseParam === 'object' && databaseParam !== null && 'routines' in databaseParam) {
      database = databaseParam;
    }
  }

  const existing = await database.routines.get(planId);
  return startPlanEnrollment(
    planId,
    {
      startDate: startDateStr,
      durationWeeks: existing?.enrollment?.durationWeeks,
    },
    database,
    ownerParam
  );
}

export function buildOccurrenceId(
  scheduleId: string,
  originalDate: string,
  enrollmentId?: string
): string {
  return enrollmentId
    ? `occ:${scheduleId}:${originalDate}:${enrollmentId}`
    : `occ:${scheduleId}:${originalDate}`;
}

export interface DayHealthScheduleStatus {
  dateStr: string;
  dayOfWeek: number;
  occurrences: WorkoutOccurrence[];
  dueOccurrences: WorkoutOccurrence[];
  completedOccurrences: WorkoutOccurrence[];
  postponedAwayOccurrences: WorkoutOccurrence[];
  skippedOccurrences: WorkoutOccurrence[];
  adHocLogs: WorkoutLog[];
  isPlannedRestDay: boolean;
  restReason?: string;
  isUnscheduledDay: boolean;
  hasConflictReview: boolean;
}

/**
 * Single authoritative daily workout occurrence resolver.
 * - Uses local date math (`parseLocalDate` / `getLocalDateString`).
 * - Respects `startDate`, `endDate`, and plan pause periods.
 * - Separates `occurrenceId` per schedule slot so multiple workouts on the same day
 *   (even for the same `routineId`) complete, postpone, and skip independently.
 * - Distinguishes `isPlannedRestDay` vs `isUnscheduledDay` ("لا توجد جلسات مجدولة اليوم").
 */
export async function getDayHealthScheduleStatus(
  targetDateStr: string = getLocalDateString(),
  database: RoutineDatabase = db
): Promise<DayHealthScheduleStatus> {
  const parsedDate = parseLocalDate(targetDateStr);
  const dayOfWeek = getTodayDayOfWeek(parsedDate);

  const [allSchedules, allRoutines, allLogs] = await Promise.all([
    database.workoutSchedules.toArray(),
    database.routines.toArray(),
    database.workoutLogs.toArray(),
  ]);

  const routineMap = new Map(allRoutines.map((r) => [r.id, r]));
  const enabledSchedules = allSchedules.filter((s) => s.isEnabled !== false);

  // Filter logs completed on targetDateStr (using local date!)
  const logsForDate = allLogs.filter((l) => {
    if (!l.completedAt) return false;
    // Handle YYYY-MM-DD prefix or full ISO timestamp
    if (/^\d{4}-\d{2}-\d{2}$/.test(l.completedAt)) return l.completedAt === targetDateStr;
    const d = new Date(l.completedAt);
    if (Number.isNaN(d.getTime())) return l.completedAt.startsWith(targetDateStr);
    return getLocalDateString(d) === targetDateStr;
  });

  const isScheduleActiveOnDate = (entry: WorkoutScheduleEntry, checkDateStr: string): boolean => {
    if (entry.isEnabled === false) return false;
    const routine = entry.routineId ? routineMap.get(entry.routineId) : undefined;
    if (routine?.isArchived) return false;
    if (routine?.enrollment && isDateWithinPausePeriods(routine.enrollment, checkDateStr)) {
      return false;
    }
    const effectiveStart = entry.startDate || routine?.enrollment?.startDate;
    const effectiveEnd = entry.endDate || routine?.enrollment?.endDate;
    if (effectiveStart && checkDateStr < effectiveStart) return false;
    if (effectiveEnd && checkDateStr > effectiveEnd) return false;
    return true;
  };

  // Check planned rest days on this weekday
  const restEntriesToday = enabledSchedules.filter(
    (s) => s.dayOfWeek === dayOfWeek && s.isRestDay && isScheduleActiveOnDate(s, targetDateStr)
  );

  const occurrences: WorkoutOccurrence[] = [];

  // 1. Regular workout slots scheduled on `dayOfWeek`
  const workoutEntriesToday = enabledSchedules.filter(
    (s) => s.dayOfWeek === dayOfWeek && !s.isRestDay && s.routineId && isScheduleActiveOnDate(s, targetDateStr)
  );

  for (const entry of workoutEntriesToday) {
    const routine = routineMap.get(entry.routineId);
    const enrollmentId = entry.enrollmentId || routine?.enrollment?.enrollmentId;
    const occId = buildOccurrenceId(entry.id, targetDateStr, enrollmentId);
    const override = (entry.overrides || []).find(
      (o) =>
        o.originalDate === targetDateStr &&
        (!enrollmentId || !o.enrollmentId || o.enrollmentId === enrollmentId)
    );

    const session = routine?.sessions?.find((s) => s.id === entry.sessionId) || routine?.sessions?.[0];

    let status: WorkoutOccurrence['status'] = 'due';
    let postponedToDate: string | undefined;
    let skipReason: string | undefined;

    if (override?.status === 'postponed') {
      status = 'postponed';
      postponedToDate = override.postponedToDate;
    } else if (override?.status === 'skipped') {
      status = 'skipped';
      skipReason = override.reason;
    }

    occurrences.push({
      occurrenceId: occId,
      scheduleId: entry.id,
      date: targetDateStr,
      originalDate: targetDateStr,
      postponedToDate,
      skipReason,
      routineId: entry.routineId,
      routineName: routine?.name || entry.sessionLabel || 'جلسة تمرين',
      sessionId: entry.sessionId || session?.id,
      sessionName: entry.sessionName || session?.name,
      scheduledTime: entry.scheduledTime ?? '',
      sessionLabel: entry.sessionLabel || session?.name || routine?.name,
      durationMinutes: entry.durationMinutes || session?.estimatedMinutes || routine?.totalEstimatedMinutes || 15,
      enrollmentId,
      weekNumber: entry.weekNumber ?? routine?.enrollment?.currentWeekNumber ?? routine?.weekNumber,
      sessionCode: entry.sessionCode ?? routine?.sessionCode,
      status,
      conflictReview: entry.conflictReview,
    });
  }

  // 2. Occurrences postponed FROM another date TO `targetDateStr`
  for (const entry of enabledSchedules) {
    if (entry.isRestDay || !entry.routineId) continue;
    const routine = routineMap.get(entry.routineId);
    if (routine?.isArchived) continue;
    if (routine?.enrollment && isDateWithinPausePeriods(routine.enrollment, targetDateStr)) continue;
    const enrollmentId = entry.enrollmentId || routine?.enrollment?.enrollmentId;

    for (const override of entry.overrides || []) {
      if (
        override.status === 'postponed' &&
        override.postponedToDate === targetDateStr &&
        override.originalDate !== targetDateStr &&
        (!enrollmentId || !override.enrollmentId || override.enrollmentId === enrollmentId)
      ) {
        const session = routine?.sessions?.find((s) => s.id === entry.sessionId) || routine?.sessions?.[0];
        occurrences.push({
          occurrenceId: override.occurrenceId || buildOccurrenceId(entry.id, override.originalDate, enrollmentId),
          scheduleId: entry.id,
          date: targetDateStr,
          originalDate: override.originalDate,
          isPostponedTarget: true,
          isDeferredIn: true,
          routineId: entry.routineId,
          routineName: routine?.name || entry.sessionLabel || 'جلسة تمرين',
          sessionId: entry.sessionId || session?.id,
          sessionName: entry.sessionName || session?.name,
          scheduledTime: entry.scheduledTime ?? '',
          sessionLabel: entry.sessionLabel || session?.name || routine?.name,
          durationMinutes: entry.durationMinutes || session?.estimatedMinutes || routine?.totalEstimatedMinutes || 15,
          enrollmentId,
          weekNumber: entry.weekNumber ?? routine?.enrollment?.currentWeekNumber ?? routine?.weekNumber,
          sessionCode: entry.sessionCode ?? routine?.sessionCode,
          status: 'due',
          conflictReview: entry.conflictReview,
        });
      }
    }
  }

  // 3. Match WorkoutLogs to occurrences on `targetDateStr`
  const consumedLogIds = new Set<string>();

  // Pass A: Exact `occurrenceId` match
  for (const occ of occurrences) {
    if (occ.status === 'postponed' || occ.status === 'skipped') continue;
    const exactLog = logsForDate.find(
      (l) => !consumedLogIds.has(l.id) && l.occurrenceId && l.occurrenceId === occ.occurrenceId
    );
    if (exactLog) {
      consumedLogIds.add(exactLog.id);
      occ.matchedLogId = exactLog.id;
      const isPartial =
        exactLog.status === 'partial' ||
        (exactLog.totalExercises > 0 && exactLog.exercisesCompleted < exactLog.totalExercises);
      occ.status = isPartial ? 'partial' : 'completed';
    }
  }

  // Pass B: Legacy/direct routineId match (1-to-1 greedy match for logs that are NOT ad-hoc and have no occurrenceId)
  for (const occ of occurrences) {
    if (occ.status !== 'scheduled' && occ.status !== 'due') continue;
    const candidateLog = logsForDate.find((l) => {
      if (consumedLogIds.has(l.id)) return false;
      if (l.isAdHoc) return false;
      if (l.occurrenceId) return false;
      if (l.routineId !== occ.routineId) return false;
      // If occurrence has an active enrollmentId, do NOT match old logs from a previous run or without enrollmentId
      // if the log was created before the enrollment startedAt.
      const routine = routineMap.get(occ.routineId);
      if (occ.enrollmentId) {
        if (l.enrollmentId && l.enrollmentId !== occ.enrollmentId) return false;
        if (!l.enrollmentId && routine?.enrollment?.startedAt && l.completedAt < routine.enrollment.startedAt) {
          return false;
        }
      }
      return true;
    });

    if (candidateLog) {
      consumedLogIds.add(candidateLog.id);
      occ.matchedLogId = candidateLog.id;
      const isPartial =
        candidateLog.status === 'partial' ||
        (candidateLog.totalExercises > 0 && candidateLog.exercisesCompleted < candidateLog.totalExercises);
      occ.status = isPartial ? 'partial' : 'completed';
    }
  }

  // Remaining logs on targetDateStr are ad-hoc / extra executions
  const adHocLogs = logsForDate.filter((l) => !consumedLogIds.has(l.id));

  // Sort occurrences: timed first (chronological), then untimed
  occurrences.sort((a, b) => {
    const aHasTime = Boolean(a.scheduledTime);
    const bHasTime = Boolean(b.scheduledTime);
    if (aHasTime && bHasTime) return a.scheduledTime.localeCompare(b.scheduledTime);
    if (aHasTime !== bHasTime) return aHasTime ? -1 : 1;
    return a.occurrenceId.localeCompare(b.occurrenceId);
  });

  const activeOccurrencesToday = occurrences.filter((o) => o.status !== 'postponed');
  const dueOccurrences = occurrences.filter((o) => o.status === 'scheduled' || o.status === 'due');
  const completedOccurrences = occurrences.filter((o) => o.status === 'completed' || o.status === 'partial');
  const postponedAwayOccurrences = occurrences.filter((o) => o.status === 'postponed');
  const skippedOccurrences = occurrences.filter((o) => o.status === 'skipped');

  const isPlannedRestDay = activeOccurrencesToday.length === 0 && restEntriesToday.length > 0;
  const isUnscheduledDay = activeOccurrencesToday.length === 0 && restEntriesToday.length === 0 && postponedAwayOccurrences.length === 0;
  const hasConflictReview = occurrences.some((o) => o.conflictReview);

  return {
    dateStr: targetDateStr,
    dayOfWeek,
    occurrences,
    dueOccurrences,
    completedOccurrences,
    postponedAwayOccurrences,
    skippedOccurrences,
    adHocLogs,
    isPlannedRestDay,
    restReason: restEntriesToday[0]?.restReason,
    isUnscheduledDay,
    hasConflictReview,
  };
}

/**
 * Postpones a single workout occurrence to `postponedToDate` without shifting
 * the rest of the schedule or overwriting existing sessions on `postponedToDate`.
 */
export async function postponeWorkoutOccurrence(
  paramsOrDb: {
    scheduleId: string;
    originalDate: string;
    postponedToDate: string;
    occurrenceId?: string;
    enrollmentId?: string;
  } | RoutineDatabase,
  occOrParams?: unknown,
  postponeDateOrDb?: unknown,
  maybeDb?: RoutineDatabase
): Promise<OccurrenceOverride> {
  const isFirstDb = paramsOrDb && typeof paramsOrDb === 'object' && 'workoutSchedules' in (paramsOrDb as object);
  const database: RoutineDatabase = isFirstDb
    ? (paramsOrDb as RoutineDatabase)
    : (occOrParams && typeof occOrParams === 'object' && 'workoutSchedules' in (occOrParams as object)
      ? (occOrParams as RoutineDatabase)
      : maybeDb || db);
  
  let params: {
    scheduleId: string;
    originalDate: string;
    postponedToDate: string;
    occurrenceId?: string;
    enrollmentId?: string;
  };

  if (isFirstDb) {
    const occ = occOrParams as Record<string, unknown>;
    params = {
      scheduleId: String(occ.scheduleId || ''),
      originalDate: String(occ.originalDate || occ.scheduledDate || occ.date || ''),
      postponedToDate: String(postponeDateOrDb || ''),
      occurrenceId: occ.occurrenceId ? String(occ.occurrenceId) : undefined,
      enrollmentId: occ.enrollmentId ? String(occ.enrollmentId) : undefined,
    };
  } else {
    params = paramsOrDb as {
      scheduleId: string;
      originalDate: string;
      postponedToDate: string;
      occurrenceId?: string;
      enrollmentId?: string;
    };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(params.postponedToDate)) {
    throw new Error('يرجى اختيار تاريخ صحيح لتأجيل الجلسة.');
  }
  if (params.postponedToDate === params.originalDate) {
    throw new Error('يرجى اختيار يوم مختلف لتأجيل الجلسة إليه.');
  }

  const owner = ownerId();
  let savedOverride: OccurrenceOverride | null = null;
  await database.transaction('rw', [database.workoutSchedules, database.pendingSync, database.syncBaselines], async () => {
    assertCurrent(database);
    const entry = await database.workoutSchedules.get(params.scheduleId);
    if (!entry) throw new Error('عنصر الجدول غير موجود.');

    const enrollmentId = params.enrollmentId || entry.enrollmentId;
    const occId = params.occurrenceId || buildOccurrenceId(entry.id, params.originalDate, enrollmentId);

    savedOverride = {
      occurrenceId: occId,
      scheduleId: entry.id,
      originalDate: params.originalDate,
      status: 'postponed',
      postponedToDate: params.postponedToDate,
      enrollmentId,
      updatedAt: new Date().toISOString(),
    };

    const nextOverrides = (entry.overrides || []).filter(
      (o) => !(o.originalDate === params.originalDate && (!enrollmentId || o.enrollmentId === enrollmentId))
    );
    nextOverrides.push(savedOverride);

    const updated: WorkoutScheduleEntry = {
      ...entry,
      overrides: nextOverrides,
    };
    await database.workoutSchedules.put(updated);
    await queueSyncEntity(database, 'workout_schedules', updated as unknown as Record<string, unknown>, 'upsert', owner);
  });

  return savedOverride!;
}

/**
 * Skips a single workout occurrence on `originalDate` with an optional reason.
 * Never counts as completed in adherence.
 */
export async function skipWorkoutOccurrence(
  paramsOrDb: {
    scheduleId: string;
    originalDate: string;
    reason?: string;
    occurrenceId?: string;
    enrollmentId?: string;
  } | RoutineDatabase,
  occOrParams?: unknown,
  reasonOrDb?: unknown,
  maybeDb?: RoutineDatabase
): Promise<OccurrenceOverride> {
  const isFirstDb = paramsOrDb && typeof paramsOrDb === 'object' && 'workoutSchedules' in (paramsOrDb as object);
  const database: RoutineDatabase = isFirstDb
    ? (paramsOrDb as RoutineDatabase)
    : (occOrParams && typeof occOrParams === 'object' && 'workoutSchedules' in (occOrParams as object)
      ? (occOrParams as RoutineDatabase)
      : maybeDb || db);

  let params: {
    scheduleId: string;
    originalDate: string;
    reason?: string;
    occurrenceId?: string;
    enrollmentId?: string;
  };

  if (isFirstDb) {
    const occ = occOrParams as Record<string, unknown>;
    params = {
      scheduleId: String(occ.scheduleId || ''),
      originalDate: String(occ.originalDate || occ.scheduledDate || occ.date || ''),
      reason: typeof reasonOrDb === 'string' ? reasonOrDb : undefined,
      occurrenceId: occ.occurrenceId ? String(occ.occurrenceId) : undefined,
      enrollmentId: occ.enrollmentId ? String(occ.enrollmentId) : undefined,
    };
  } else {
    params = paramsOrDb as {
      scheduleId: string;
      originalDate: string;
      reason?: string;
      occurrenceId?: string;
      enrollmentId?: string;
    };
  }
  const owner = ownerId();
  let savedOverride: OccurrenceOverride | null = null;
  await database.transaction('rw', [database.workoutSchedules, database.pendingSync, database.syncBaselines], async () => {
    assertCurrent(database);
    const entry = await database.workoutSchedules.get(params.scheduleId);
    if (!entry) throw new Error('عنصر الجدول غير موجود.');

    const enrollmentId = params.enrollmentId || entry.enrollmentId;
    const occId = params.occurrenceId || buildOccurrenceId(entry.id, params.originalDate, enrollmentId);

    savedOverride = {
      occurrenceId: occId,
      scheduleId: entry.id,
      originalDate: params.originalDate,
      status: 'skipped',
      reason: params.reason?.trim() || undefined,
      enrollmentId,
      updatedAt: new Date().toISOString(),
    };

    const nextOverrides = (entry.overrides || []).filter(
      (o) => !(o.originalDate === params.originalDate && (!enrollmentId || o.enrollmentId === enrollmentId))
    );
    nextOverrides.push(savedOverride);

    const updated: WorkoutScheduleEntry = {
      ...entry,
      overrides: nextOverrides,
    };
    await database.workoutSchedules.put(updated);
    await queueSyncEntity(database, 'workout_schedules', updated as unknown as Record<string, unknown>, 'upsert', owner);
  });

  return savedOverride!;
}

export async function clearOccurrenceOverride(
  scheduleId: string,
  originalDate: string,
  database: RoutineDatabase = db,
  owner: string | null = ownerId()
): Promise<void> {
  await database.transaction('rw', [database.workoutSchedules, database.pendingSync, database.syncBaselines], async () => {
    assertCurrent(database);
    const entry = await database.workoutSchedules.get(scheduleId);
    if (!entry) return;
    const updated: WorkoutScheduleEntry = {
      ...entry,
      overrides: (entry.overrides || []).filter((o) => o.originalDate !== originalDate),
    };
    await database.workoutSchedules.put(updated);
    await queueSyncEntity(database, 'workout_schedules', updated as unknown as Record<string, unknown>, 'upsert', owner);
  });
}

export async function resolveScheduleConflict(
  scheduleIdOrDayOfWeekOrDb: string | number | RoutineDatabase,
  resolutionOrKeepIdsOrDayOfWeek?: 'keep_both' | 'remove_this' | number | string[],
  databaseOrKeepIds?: RoutineDatabase | string[],
  ownerParam: string | null = ownerId()
): Promise<void> {
  // Overload: resolveScheduleConflict(db, dayOfWeek, keepEntryIds)
  if (
    typeof scheduleIdOrDayOfWeekOrDb === 'object' &&
    scheduleIdOrDayOfWeekOrDb !== null &&
    'workoutSchedules' in scheduleIdOrDayOfWeekOrDb
  ) {
    const database = scheduleIdOrDayOfWeekOrDb as RoutineDatabase;
    const dayOfWeek = resolutionOrKeepIdsOrDayOfWeek as number;
    const keepIds = (databaseOrKeepIds as string[]) || [];
    await database.transaction('rw', [database.workoutSchedules, database.pendingSync, database.syncBaselines], async () => {
      assertCurrent(database);
      const sameDay = await database.workoutSchedules.where('dayOfWeek').equals(dayOfWeek).toArray();
      for (const entry of sameDay) {
        if (keepIds.length > 0 && !keepIds.includes(entry.id)) {
          await queueSyncEntity(database, 'workout_schedules', entry as unknown as Record<string, unknown>, 'delete', ownerParam || ownerId());
          await database.workoutSchedules.delete(entry.id);
        } else if (entry.conflictReview) {
          const cleaned = { ...entry, conflictReview: false };
          await database.workoutSchedules.put(cleaned);
          await queueSyncEntity(database, 'workout_schedules', cleaned as unknown as Record<string, unknown>, 'upsert', ownerParam || ownerId());
        }
      }
    });
    return;
  }

  const scheduleId = String(scheduleIdOrDayOfWeekOrDb);
  const resolution = resolutionOrKeepIdsOrDayOfWeek as 'keep_both' | 'remove_this';
  const database = (databaseOrKeepIds as RoutineDatabase) || db;
  const owner = ownerParam || ownerId();

  await database.transaction('rw', [database.workoutSchedules, database.pendingSync, database.syncBaselines], async () => {
    assertCurrent(database);
    const target = await database.workoutSchedules.get(scheduleId);
    if (!target) return;

    if (resolution === 'remove_this') {
      await queueSyncEntity(database, 'workout_schedules', target as unknown as Record<string, unknown>, 'delete', owner);
      await database.workoutSchedules.delete(scheduleId);
    }

    // Clear conflictReview flag on remaining entries for the same dayOfWeek
    const sameDay = (await database.workoutSchedules.where('dayOfWeek').equals(target.dayOfWeek).toArray());
    for (const s of sameDay) {
      if (s.conflictReview) {
        const cleaned: WorkoutScheduleEntry = { ...s, conflictReview: false };
        await database.workoutSchedules.put(cleaned);
        await queueSyncEntity(database, 'workout_schedules', cleaned as unknown as Record<string, unknown>, 'upsert', owner);
      }
    }
  });
}

export interface HealthAdherenceMetrics {
  startDate: string;
  endDate: string;
  scheduledCount: number;
  completedCount: number;
  completedScheduledCount: number;
  partialCount: number;
  partialScheduledCount: number;
  skippedCount: number;
  postponedCount: number;
  missedCount: number;
  adHocCount: number;
  adHocCompletedCount: number;
  plannedRestDaysCount: number;
  adherencePercent: number | null;
  adherenceRate: number;
}

export async function getHealthAdherenceMetrics(
  optionsOrDays?: {
    startDateStr?: string;
    endDateStr?: string;
    routineId?: string;
  } | number,
  database: RoutineDatabase = db
): Promise<HealthAdherenceMetrics> {
  let options: { startDateStr?: string; endDateStr?: string; routineId?: string } | undefined;

  if (typeof optionsOrDays === 'number') {
    const end = new Date();
    const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - (optionsOrDays - 1));
    options = {
      startDateStr: getLocalDateString(start),
      endDateStr: getLocalDateString(end),
    };
  } else {
    options = optionsOrDays;
  }

  const endDateStr = options?.endDateStr || getLocalDateString();
  let startDateStr = options?.startDateStr;
  if (!startDateStr) {
    const end = parseLocalDate(endDateStr);
    const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 6);
    startDateStr = getLocalDateString(start);
  }

  const start = parseLocalDate(startDateStr);
  const end = parseLocalDate(endDateStr);

  let scheduledCount = 0;
  let completedCount = 0;
  let partialCount = 0;
  let skippedCount = 0;
  let postponedCount = 0;
  let adHocCount = 0;
  let plannedRestDaysCount = 0;

  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  while (cursor <= end) {
    const dateStr = getLocalDateString(cursor);
    const dayStatus = await getDayHealthScheduleStatus(dateStr, database);

    if (dayStatus.isPlannedRestDay) {
      plannedRestDaysCount++;
    }

    const relevantOccurrences = options?.routineId
      ? dayStatus.occurrences.filter((o) => o.routineId === options.routineId)
      : dayStatus.occurrences;

    for (const occ of relevantOccurrences) {
      if (occ.status === 'postponed') {
        postponedCount++;
        continue;
      }
      scheduledCount++;
      if (occ.status === 'completed') completedCount++;
      else if (occ.status === 'partial') partialCount++;
      else if (occ.status === 'skipped') skippedCount++;
    }

    const relevantAdHoc = options?.routineId
      ? dayStatus.adHocLogs.filter((l) => l.routineId === options.routineId)
      : dayStatus.adHocLogs;
    adHocCount += relevantAdHoc.length;

    cursor.setDate(cursor.getDate() + 1);
  }

  const rate = scheduledCount > 0 ? Math.round((completedCount / scheduledCount) * 100) : 0;

  return {
    startDate: startDateStr,
    endDate: endDateStr,
    scheduledCount,
    completedCount,
    completedScheduledCount: completedCount,
    partialCount,
    partialScheduledCount: partialCount,
    skippedCount,
    postponedCount,
    missedCount: Math.max(0, scheduledCount - completedCount - partialCount - skippedCount),
    adHocCount,
    adHocCompletedCount: adHocCount,
    plannedRestDaysCount,
    adherencePercent: scheduledCount > 0 ? rate : null,
    adherenceRate: rate,
  };
}
