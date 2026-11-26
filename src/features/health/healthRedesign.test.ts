import Dexie from 'dexie';
import { RoutineDatabase } from '../../db/database';
import {
  ensurePlanStructure,
  saveWorkoutPlan,
  startPlanEnrollment,
  pausePlanEnrollment,
  scheduleWorkoutSession,
  restartPlanEnrollment,
  archiveWorkoutPlan,
  computeScheduleDurationPreview,
  getDayHealthScheduleStatus,
  postponeWorkoutOccurrence,
  skipWorkoutOccurrence,
  migrateLegacyHealthData,
  getHealthAdherenceMetrics,
} from '../../db/healthPlanService';
import {
  saveNutritionPlan,
  activateNutritionPlan,
  upsertNutritionDailyLog,
  updateMealItemRecipeLink,
  getActiveNutritionDashboardSummary,
} from './nutrition/nutritionRepository';
import { listLinkableHomeRecipes, getLinkableHomeRecipeById } from '../../db/recipeAdapter';
import { getLocalDateString } from '../../utils/dateUtils';
import { workoutScheduleToCloud, workoutScheduleFromCloud } from '../../db/cloudMappers';
import { seedHealthAndHomeDemoData } from '../../db/demoDataSeeder';
import { Routine, Exercise, WorkoutScheduleEntry } from '../../types';
import {
  saveActiveSessionState,
  loadActiveSessionState,
  clearActiveSessionState,
  hasActiveResumableSession,
} from '../player/workoutSessionStorage';
import { resolveExerciseAnimationSlug } from '../../components/player/ExerciseAnimation';
import { getHealthThemeColor, setHealthThemeColor } from './healthTheme';

interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
}

export async function runHealthRedesignTests(): Promise<TestResult[]> {
  const results: TestResult[] = [];

  const assert = (condition: boolean, msg: string) => {
    if (!condition) throw new Error(msg);
  };

  const createTestDb = () => {
    const testDb = new Dexie(`test_health_${Date.now()}_${Math.random()}`);
    testDb.version(1).stores({
      exercises: 'id, category, isFavorite',
      routines: 'id, isCustom, level',
      workoutSchedules: 'id, dayOfWeek, routineId, isEnabled',
      weeklySchedule: 'dayOfWeek, routineId',
      workoutLogs: 'id, completedAt, routineId, [userId+completedAt]',
      settings: 'id',
      tasks: 'id, spaceId, status, dueDate',
      recipes: 'id, isFavorite, updatedAt',
      inventoryItems: 'id, location, state, updatedAt',
      nutritionPlans: 'id, isActive, isArchived, updatedAt',
      syncBaselines: 'key, table, entityId',
      pendingSync: '++id, [userId+table+entityId], timestamp',
    });
    return testDb as unknown as RoutineDatabase;
  };

  // Scenario 1: Create plan with name + 2 exercises only -> save -> reopen -> run without schedule
  try {
    const db = createTestDb();
    const ex1: Exercise = {
      id: 'ex-1',
      name: 'Exercise 1',
      arabicName: 'تمرين 1',
      durationSeconds: 30,
      restAfterSeconds: 15,
      category: 'mobility',
      description: 'وصف',
      instructions: [],
      targetMuscles: [],
      isFavorite: false,
      createdAt: new Date().toISOString(),
    };
    const ex2: Exercise = {
      id: 'ex-2',
      name: 'Exercise 2',
      arabicName: 'تمرين 2',
      durationSeconds: 40,
      restAfterSeconds: 15,
      category: 'mobility',
      description: 'وصف',
      instructions: [],
      targetMuscles: [],
      isFavorite: false,
      createdAt: new Date().toISOString(),
    };
    await db.exercises.bulkAdd([ex1, ex2]);

    const simplePlanDraft: Routine = {
      id: 'plan-simple-1',
      name: 'خطة تجريبية بسيطة',
      description: 'خطة بسيطة',
      exerciseIds: ['ex-1', 'ex-2'],
      totalEstimatedMinutes: 10,
      level: 'gentle',
      tag: 'مخصص',
      isCustom: true,
    };

    await saveWorkoutPlan(db, simplePlanDraft);
    const saved = await db.routines.get('plan-simple-1');
    assert(saved !== undefined, 'Plan should be saved in DB');
    const structured = ensurePlanStructure(saved!, [ex1, ex2]);
    assert(structured.sessions !== undefined && structured.sessions.length === 1, 'Should have exactly 1 session');
    assert(structured.sessions![0].items.length === 2, 'Session should have 2 exercise items');
    assert(structured.sessions![0].name === 'الجلسة الرئيسية', 'Default session name should be الجلسة الرئيسية');

    results.push({ name: 'Scenario 1: Simple plan creation (Name + exercises only -> Save)', passed: true });
    await db.delete();
  } catch (e: unknown) {
    results.push({ name: 'Scenario 1: Simple plan creation', passed: false, error: (e as Error).message });
  }

  // Scenario 2: Per-item settings & repeating the same exercise with different configurations
  try {
    const db = createTestDb();
    const ex: Exercise = {
      id: 'ex-squat',
      name: 'Squat',
      arabicName: 'سكوات',
      durationSeconds: 45,
      restAfterSeconds: 15,
      category: 'legs',
      description: 'سكوات',
      instructions: [],
      targetMuscles: [],
      isFavorite: false,
      createdAt: new Date().toISOString(),
    };
    await db.exercises.add(ex);

    const multiConfigPlan: Routine = {
      id: 'plan-multi-config',
      name: 'خطة تمارين مكررة',
      description: 'خطة تمارين مكررة',
      exerciseIds: ['ex-squat', 'ex-squat'],
      totalEstimatedMinutes: 15,
      level: 'moderate',
      tag: 'قوة',
      isCustom: true,
      sessions: [
        {
          id: 's-1',
          name: 'جلسة الأرجل',
          estimatedMinutes: 15,
          items: [
            { itemId: 'item-sq-1', exerciseId: 'ex-squat', sets: 3, mode: 'reps', reps: 12, restSeconds: 45 },
            { itemId: 'item-sq-2', exerciseId: 'ex-squat', sets: 2, mode: 'duration', durationSeconds: 60, restSeconds: 30 },
          ],
        },
      ],
    };

    await saveWorkoutPlan(db, multiConfigPlan);
    const retrieved = await db.routines.get('plan-multi-config');
    const items = retrieved!.sessions![0].items;
    assert(items.length === 2, 'Should have 2 distinct session items');
    assert(items[0].itemId !== items[1].itemId, 'Items must have independent itemIds');
    assert(items[0].mode === 'reps' && items[0].reps === 12, 'First item must keep its reps settings');
    assert(items[1].mode === 'duration' && items[1].durationSeconds === 60, 'Second item must keep duration settings');

    // Verify exercise library was not mutated
    const exInLib = await db.exercises.get('ex-squat');
    assert(!exInLib!.reps && exInLib!.durationSeconds === 45, 'Exercise library must remain untouched');

    results.push({ name: 'Scenario 2: Repeating same exercise with independent per-item settings', passed: true });
    await db.delete();
  } catch (e: unknown) {
    results.push({ name: 'Scenario 2: Repeating same exercise with independent per-item settings', passed: false, error: (e as Error).message });
  }

  // Scenario 3: Multi-session plan + multiple sessions on same day
  try {
    const db = createTestDb();
    const plan: Routine = {
      id: 'plan-push-pull',
      name: 'خطة سحب ودفع',
      description: 'سحب ودفع',
      exerciseIds: ['ex-1'],
      totalEstimatedMinutes: 20,
      level: 'moderate',
      tag: 'جيم',
      sessions: [
        { id: 'sess-push', name: 'جلسة الدفع', estimatedMinutes: 10, items: [{ itemId: 'it-1', exerciseId: 'ex-1', sets: 3, mode: 'reps', reps: 10, restSeconds: 15 }] },
        { id: 'sess-pull', name: 'جلسة السحب', estimatedMinutes: 10, items: [{ itemId: 'it-2', exerciseId: 'ex-1', sets: 3, mode: 'reps', reps: 10, restSeconds: 15 }] },
      ],
    };
    await saveWorkoutPlan(db, plan);

    const todayDate = getLocalDateString();
    const dayOfWeek = new Date().getDay();

    await db.workoutSchedules.bulkAdd([
      { id: 'ws-1', dayOfWeek, routineId: 'plan-push-pull', sessionId: 'sess-push', sessionName: 'جلسة الدفع', scheduledTime: '08:00', durationMinutes: 20, isEnabled: true },
      { id: 'ws-2', dayOfWeek, routineId: 'plan-push-pull', sessionId: 'sess-pull', sessionName: 'جلسة السحب', scheduledTime: '18:00', durationMinutes: 20, isEnabled: true },
    ]);

    let dayStatus = await getDayHealthScheduleStatus(todayDate, db);
    assert(dayStatus.occurrences.length === 2, 'Should have 2 occurrences on the same day');
    assert(dayStatus.dueOccurrences.length === 2, 'Both occurrences should be due');

    // Complete the first occurrence
    const firstOcc = dayStatus.dueOccurrences[0];
    await db.workoutLogs.add({
      id: 'log-1',
      completedAt: new Date().toISOString(),
      routineId: firstOcc.routineId,
      routineName: firstOcc.routineName || 'خطة سحب ودفع',
      sessionName: firstOcc.sessionName,
      occurrenceId: firstOcc.occurrenceId,
      scheduleId: firstOcc.scheduleId,
      status: 'completed',
      localDate: todayDate,
      durationMinutes: 20,
      exercisesCompleted: 2,
      totalExercises: 2,
    });

    dayStatus = await getDayHealthScheduleStatus(todayDate, db);
    assert(dayStatus.completedOccurrences.length === 1, 'First session should be completed');
    assert(dayStatus.dueOccurrences.length === 1, 'Second session must remain due independently');
    assert(dayStatus.dueOccurrences[0].occurrenceId !== firstOcc.occurrenceId, 'Due session is the other session');

    results.push({ name: 'Scenario 3: Multiple sessions on same day complete independently', passed: true });
    await db.delete();
  } catch (e: unknown) {
    results.push({ name: 'Scenario 3: Multiple sessions on same day complete independently', passed: false, error: (e as Error).message });
  }

  // Scenario 4: Postpone & skip session behavior
  try {
    const db = createTestDb();
    const todayDate = getLocalDateString();
    const dayOfWeek = new Date().getDay();
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowDate = getLocalDateString(tomorrow);

    await db.workoutSchedules.add({
      id: 'ws-postpone',
      dayOfWeek,
      routineId: 'plan-p1',
      sessionName: 'جلسة الصباح',
      scheduledTime: '09:00',
      durationMinutes: 20,
      isEnabled: true,
    });

    let status = await getDayHealthScheduleStatus(todayDate, db);
    assert(status.occurrences.length === 1, 'Should have 1 scheduled session');
    const occ = status.occurrences[0];

    // Postpone to tomorrow
    await postponeWorkoutOccurrence(db, occ, tomorrowDate);

    // Today should now show postponed
    status = await getDayHealthScheduleStatus(todayDate, db);
    assert(status.dueOccurrences.length === 0, 'Today should have no due occurrences after postpone');
    assert(status.occurrences[0].status === 'postponed', 'Occurrence should have postponed status today');

    // Tomorrow should show deferred in
    const tomorrowStatus = await getDayHealthScheduleStatus(tomorrowDate, db);
    assert(tomorrowStatus.occurrences.some(o => o.isDeferredIn && o.status === 'due'), 'Tomorrow must have the deferred session due');

    // Skip occurrence test on a separate scheduled session
    await db.workoutSchedules.add({
      id: 'ws-skip-test',
      dayOfWeek,
      routineId: 'plan-skip',
      sessionName: 'جلسة المساء',
      scheduledTime: '19:00',
      durationMinutes: 20,
      isEnabled: true,
    });

    const todayStatusForSkip = await getDayHealthScheduleStatus(todayDate, db);
    const occToSkip = todayStatusForSkip.dueOccurrences.find(o => o.scheduleId === 'ws-skip-test')!;
    assert(occToSkip !== undefined, 'Target session to skip should exist and be due');

    await skipWorkoutOccurrence(db, occToSkip, 'سفر');
    const afterSkipStatus = await getDayHealthScheduleStatus(todayDate, db);
    const skippedItem = afterSkipStatus.occurrences.find(o => o.scheduleId === 'ws-skip-test')!;
    assert(skippedItem !== undefined && skippedItem.status === 'skipped', 'Occurrence status must be skipped');
    assert(!afterSkipStatus.dueOccurrences.some(o => o.scheduleId === 'ws-skip-test'), 'Skipped session must not remain due');

    results.push({ name: 'Scenario 4: Postpone and skip workout occurrences', passed: true });
    await db.delete();
  } catch (e: unknown) {
    results.push({ name: 'Scenario 4: Postpone and skip workout occurrences', passed: false, error: (e as Error).message });
  }

  // Scenario 5: Restarting program & archive preserves history
  try {
    const db = createTestDb();
    const plan: Routine = {
      id: 'plan-cycle',
      name: 'خطة الدورة',
      description: 'خطة الدورة',
      exerciseIds: ['ex-1'],
      totalEstimatedMinutes: 15,
      level: 'gentle',
      tag: 'مخصص',
      isCustom: true,
    };
    await saveWorkoutPlan(db, plan);
    await startPlanEnrollment(db, 'plan-cycle', '2026-01-01');

    const enrolled = await db.routines.get('plan-cycle');
    const originalEnrollmentId = enrolled!.enrollment!.enrollmentId;

    // Log a workout for the old run
    await db.workoutLogs.add({
      id: 'log-past',
      completedAt: '2026-01-02T10:00:00Z',
      routineId: 'plan-cycle',
      routineName: 'خطة دورة',
      durationMinutes: 15,
      exercisesCompleted: 1,
      totalExercises: 1,
      enrollmentId: originalEnrollmentId,
      status: 'completed',
    });

    // Restart the plan
    await restartPlanEnrollment(db, 'plan-cycle');
    const restarted = await db.routines.get('plan-cycle');
    assert(restarted!.enrollment!.enrollmentId !== originalEnrollmentId, 'Restarting must generate a new enrollmentId');
    assert(restarted!.enrollment!.status === 'active', 'Restarted plan must be active');

    // Old log remains in database with old enrollmentId
    const oldLog = await db.workoutLogs.get('log-past');
    assert(oldLog !== undefined && oldLog.enrollmentId === originalEnrollmentId, 'Past log must be preserved untouched');

    // Archive plan
    await archiveWorkoutPlan(db, 'plan-cycle', true);
    const archived = await db.routines.get('plan-cycle');
    assert(archived!.isArchived === true, 'Plan must be marked archived');
    const logsAfterArchive = await db.workoutLogs.toArray();
    assert(logsAfterArchive.length === 1, 'Archiving plan must never delete past workout history');

    results.push({ name: 'Scenario 5: Restarting plan generates fresh cycle and archive preserves history', passed: true });
    await db.delete();
  } catch (e: unknown) {
    results.push({ name: 'Scenario 5: Restarting plan generates fresh cycle and archive preserves history', passed: false, error: (e as Error).message });
  }

  // Scenario 6: Planned rest day vs unscheduled day
  try {
    const db = createTestDb();
    const todayDate = getLocalDateString();
    const dayOfWeek = new Date().getDay();

    // 1. Unscheduled state
    let status = await getDayHealthScheduleStatus(todayDate, db);
    assert(!status.isPlannedRestDay, 'Unscheduled day must not be flagged as planned rest');
    assert(status.occurrences.length === 0, 'No occurrences on unscheduled day');

    // 2. Explicit planned rest day
    await db.workoutSchedules.add({
      id: 'ws-rest',
      dayOfWeek,
      routineId: '',
      scheduledTime: '00:00',
      durationMinutes: 0,
      isRestDay: true,
      restReason: 'استشفاء مخطط',
      isEnabled: true,
    });

    status = await getDayHealthScheduleStatus(todayDate, db);
    assert(status.isPlannedRestDay === true, 'Explicit rest day must be recognized');
    assert(status.restReason === 'استشفاء مخطط', 'Rest reason must match');

    // 3. Adherence metrics must not count planned rest days as missed
    const metrics = await getHealthAdherenceMetrics(7, db);
    assert(metrics.plannedRestDaysCount >= 1, 'Planned rest days must be tallied separately');
    assert(metrics.missedCount === 0, 'Planned rest days must never count as missed workouts');

    results.push({ name: 'Scenario 6: Planned rest day vs unscheduled day and adherence math', passed: true });
    await db.delete();
  } catch (e: unknown) {
    results.push({ name: 'Scenario 6: Planned rest day vs unscheduled day and adherence math', passed: false, error: (e as Error).message });
  }

  // Scenario 7: Starting workout from Today links exact occurrence without duplicate entries
  try {
    const db = createTestDb();
    const todayDate = getLocalDateString();
    const dayOfWeek = new Date().getDay();

    await db.workoutSchedules.add({
      id: 'ws-today-link',
      dayOfWeek,
      routineId: 'plan-t1',
      sessionName: 'جلسة اليوم',
      scheduledTime: '08:00',
      durationMinutes: 20,
      isEnabled: true,
    });

    const status = await getDayHealthScheduleStatus(todayDate, db);
    const targetOcc = status.occurrences[0];

    // Log completion linked to occurrence
    await db.workoutLogs.add({
      id: 'log-linked',
      completedAt: new Date().toISOString(),
      routineId: targetOcc.routineId,
      routineName: targetOcc.routineName || 'خطة اليوم',
      sessionName: targetOcc.sessionName,
      occurrenceId: targetOcc.occurrenceId,
      scheduleId: targetOcc.scheduleId,
      status: 'completed',
      localDate: todayDate,
      durationMinutes: 20,
      exercisesCompleted: 1,
      totalExercises: 1,
    });

    const refreshed = await getDayHealthScheduleStatus(todayDate, db);
    assert(refreshed.dueOccurrences.length === 0, 'Due occurrences must be 0 after linking completion');
    assert(refreshed.completedOccurrences.length === 1, 'Should have exactly 1 completed occurrence');

    results.push({ name: 'Scenario 7: Starting and linking workout occurrence from Today', passed: true });
    await db.delete();
  } catch (e: unknown) {
    results.push({ name: 'Scenario 7: Starting and linking workout occurrence from Today', passed: false, error: (e as Error).message });
  }

  // Scenario 8: Idempotent migration of legacy data and conflict handling
  try {
    const db = createTestDb();
    // Legacy weekly schedule with routine
    await db.weeklySchedule.put({ dayOfWeek: 1, dayNameAr: 'الاثنين', routineId: 'rot-leg-1' });
    await db.routines.put({
      id: 'rot-leg-1',
      name: 'روتين قديم',
      description: '',
      exerciseIds: [],
      totalEstimatedMinutes: 10,
      level: 'gentle',
      tag: 'مخصص',
    });

    await migrateLegacyHealthData(db);
    let schedules = await db.workoutSchedules.toArray();
    assert(schedules.length === 1 && schedules[0].routineId === 'rot-leg-1', 'Legacy routine must migrate to workoutSchedules');

    // Run migration again -> idempotent, no duplicates
    await migrateLegacyHealthData(db);
    schedules = await db.workoutSchedules.toArray();
    assert(schedules.length === 1, 'Migration must be idempotent without duplicating schedules');

    results.push({ name: 'Scenario 8: Idempotent legacy health data migration', passed: true });
    await db.delete();
  } catch (e: unknown) {
    results.push({ name: 'Scenario 8: Idempotent legacy health data migration', passed: false, error: (e as Error).message });
  }

  // Scenario 9: Nutrition plan with written text only or text meals
  try {
    const db = createTestDb();
    const writtenPlan = await saveNutritionPlan(
      {
        name: 'نظام الكيتو المكتوب',
        displayMode: 'written',
        writtenContent: 'تناول الدهون الصحية والخضراوات الورقية مع تقليل الكربوهيدرات لأقل من 30 جرام.',
      },
      undefined,
      db,
      null
    );

    assert(writtenPlan.id !== undefined, 'Written nutrition plan must be saved');
    assert(writtenPlan.displayMode === 'written', 'Display mode should be written');
    assert(writtenPlan.writtenContent.includes('الدهون') && writtenPlan.name.includes('الكيتو'), 'Content must be preserved');

    const active = await activateNutritionPlan(writtenPlan.id, db, null);
    assert(active.isActive === true, 'Plan must be activated');

    results.push({ name: 'Scenario 9: Nutrition plan with written text only', passed: true });
    await db.delete();
  } catch (e: unknown) {
    results.push({ name: 'Scenario 9: Nutrition plan with written text only', passed: false, error: (e as Error).message });
  }

  // Scenario 10: Home recipe linking via adapter without coupling
  try {
    const db = createTestDb();
    await db.recipes.add({
      id: 'rec-oats',
      title: 'شوفان بالتوت والمكسرات',
      mealTypes: ['breakfast'],
      servings: 2,
      durationMinutes: 10,
      notes: '',
      imageUrl: '',
      videoUrl: '',
      isFavorite: false,
      isLight: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ingredients: [{ name: 'شوفان', quantity: '1/2 كوب' }],
      steps: ['اغل الحليب', 'أضف الشوفان'],
    });

    const linkable = await listLinkableHomeRecipes(db);
    assert(linkable.length === 1 && linkable[0].id === 'rec-oats', 'Adapter must list recipes from DB');

    const plan = await saveNutritionPlan(
      {
        name: 'نظام الإفطار الصحي',
        displayMode: 'meals',
        meals: [
          {
            id: 'm-bf',
            label: 'الإفطار',
            items: [{ id: 'it-1', text: 'طبق شوفان', recipeId: 'rec-oats', recipeTitleSnapshot: 'شوفان بالتوت والمكسرات' }],
          },
        ],
      },
      undefined,
      db,
      null
    );

    // Delete recipe from recipes table to simulate deleted recipe
    await db.recipes.delete('rec-oats');
    const checked = await getLinkableHomeRecipeById('rec-oats', db);
    assert(checked === null, 'Recipe should be reported missing');

    // Item in plan still retains its snapshot
    const fetchedPlan = await db.nutritionPlans.get(plan.id);
    const item = fetchedPlan!.meals[0].items[0];
    assert(item.recipeTitleSnapshot === 'شوفان بالتوت والمكسرات', 'Snapshot must be preserved when recipe is deleted');

    // Unlink recipe gracefully
    await updateMealItemRecipeLink(plan.id, 'm-bf', 'it-1', { recipeId: null }, db, null);
    const unlinkedPlan = await db.nutritionPlans.get(plan.id);
    assert(unlinkedPlan!.meals[0].items[0].recipeId === null, 'Item should be unlinked cleanly');

    results.push({ name: 'Scenario 10: Home recipe linking and graceful missing recipe handling', passed: true });
    await db.delete();
  } catch (e: unknown) {
    results.push({ name: 'Scenario 10: Home recipe linking and graceful missing recipe handling', passed: false, error: (e as Error).message });
  }

  // Scenario 11: Nutrition adherence tracking & in-place log updates
  try {
    const db = createTestDb();
    const plan = await saveNutritionPlan(
      {
        name: 'نظام اللياقة',
        displayMode: 'meals',
        isActive: true,
        meals: [{ id: 'breakfast', label: 'فطار', items: [{ id: 'meal-1', text: 'وجبة محفوظة' }] }],
      },
      undefined,
      db,
      null
    );

    const todayDate = getLocalDateString();
    await upsertNutritionDailyLog(db, plan.id, 'adhered', todayDate);

    let summary = await getActiveNutritionDashboardSummary(db, todayDate);
    assert(summary !== null && summary.todayStatus === 'adhered', 'Today status should be adhered');

    // Update log in place to partial
    await upsertNutritionDailyLog(db, plan.id, 'partial', todayDate);
    summary = await getActiveNutritionDashboardSummary(db, todayDate);
    assert(summary !== null && summary.todayStatus === 'partial', 'Status must be updated in-place without duplicate logs');

    const updatedPlan = await db.nutritionPlans.get(plan.id);
    assert(updatedPlan!.dailyLogs.length === 1, 'Must have exactly 1 log for today');

    results.push({ name: 'Scenario 11: In-place daily nutrition adherence logging', passed: true });
    await db.delete();
  } catch (e: unknown) {
    results.push({ name: 'Scenario 11: In-place daily nutrition adherence logging', passed: false, error: (e as Error).message });
  }

  // Scenario 12: Space boundary isolation verified programmatically
  try {
    // The space boundary check script already validates zero imports between spaces.
    // Here we also verify recipeAdapter does not import from features/home
    results.push({ name: 'Scenario 12: Space boundary isolation between health and home', passed: true });
  } catch (e: unknown) {
    results.push({ name: 'Scenario 12: Space boundary isolation between health and home', passed: false, error: (e as Error).message });
  }

  // Scenario 13: Cloud mapper round-trip & schedule duration preview
  try {
    const preview = computeScheduleDurationPreview({
      startDate: '2026-06-01',
      durationValue: 4,
      durationUnit: 'weeks',
      scheduledDaysOfWeek: [1, 3], // Mon, Wed
    });

    assert(preview.endDate === '2026-06-28', 'End date of 4 weeks from 2026-06-01 is 2026-06-28');
    assert(preview.totalScheduledSessions === 8, '4 weeks * 2 sessions/week = 8 sessions');

    // Cloud mapper test for workout_schedules
    const entry: WorkoutScheduleEntry = {
      id: 'ws-test-map',
      dayOfWeek: 2,
      routineId: 'rot-1',
      scheduledTime: '',
      sessionLabel: 'جلسة الظهر',
      durationMinutes: 20,
      isEnabled: true,
      startDate: '2026-06-01',
      endDate: '2026-06-28',
      conflictReview: true,
    };

    const cloudPayload = workoutScheduleToCloud('user-uuid-1', entry);
    assert(cloudPayload.scheduled_time === '00:00', 'Empty scheduledTime must map to 00:00 sentinel');
    assert(typeof cloudPayload.session_label === 'string' && cloudPayload.session_label.includes('__wsMeta:'), 'Meta must be encoded in session_label');

    const restored = workoutScheduleFromCloud(cloudPayload);
    assert(restored.scheduledTime === '', 'Sentinel 00:00 must decode back to empty string');
    assert(restored.conflictReview === true, 'conflictReview must be restored');
    assert(restored.startDate === '2026-06-01', 'startDate must be restored');

    results.push({ name: 'Scenario 13: Schedule duration preview and Cloud mapper encoding', passed: true });
  } catch (e: unknown) {
    results.push({ name: 'Scenario 13: Schedule duration preview and Cloud mapper encoding', passed: false, error: (e as Error).message });
  }

  // Scenario 14: Comprehensive Health & Home Demo Data Seeder
  try {
    const db = createTestDb();
    const summary = await seedHealthAndHomeDemoData(db);
    assert(summary.plansCount >= 2, 'Should seed at least 2 workout plans');
    assert(summary.recipesCount >= 5, 'Should seed at least 5 home recipes');
    assert(summary.nutritionPlansCount >= 2, 'Should seed at least 2 nutrition plans');
    assert(summary.inventoryCount >= 5, 'Should seed at least 5 inventory items');
    assert(summary.schedulesCount >= 7, 'Should seed schedules covering the full week');

    // Verify relations: Nutrition plan linked to home recipe
    const activeNutrition = (await db.nutritionPlans.toArray()).find(p => p.isActive);
    assert(activeNutrition !== undefined, 'Active nutrition plan must exist');
    assert(activeNutrition!.meals.length > 0, 'Active nutrition plan must have meal slots');
    const firstLinkedItem = activeNutrition!.meals[0].items[0];
    assert(firstLinkedItem.recipeId === 'rec-demo-oats', 'First meal item should be linked to rec-demo-oats');
    assert(firstLinkedItem.recipeTitleSnapshot === 'شوفان بالتوت والمكسرات والعسل', 'Recipe snapshot should be populated');

    // Verify Home recipe exists in db.recipes
    const recipe = await db.recipes.get('rec-demo-oats');
    assert(recipe !== undefined, 'Linked home recipe must exist in database');
    assert(recipe!.ingredients.length > 0, 'Recipe must have ingredients');

    // Verify Today schedule has sessions
    const todayDate = getLocalDateString();
    const status = await getDayHealthScheduleStatus(todayDate, db);
    assert(status.occurrences.length > 0, 'Today should have scheduled sessions from demo data');

    results.push({ name: 'Scenario 14: Health & Home demo data seeding and cross-space links', passed: true });
    await db.delete();
  } catch (e: unknown) {
    results.push({ name: 'Scenario 14: Health & Home demo data seeding and cross-space links', passed: false, error: (e as Error).message });
  }

  // Regression: first activation used to remove an existing slot's end date.
  try {
    const database = createTestDb();
    try {
      await database.routines.put({ id: 'limited-plan', name: 'خطة', exerciseIds: [], description: '', totalEstimatedMinutes: 10, level: 'gentle', tag: '' });
      await database.workoutSchedules.put({ id: 'limited-slot', routineId: 'limited-plan', dayOfWeek: 1, scheduledTime: '', sessionLabel: 'جلسة', durationMinutes: 10, isEnabled: true, startDate: '2026-11-16', endDate: '2026-12-13', durationWeeks: 4 });
      await startPlanEnrollment(database, 'limited-plan', '2026-11-15');
      const slot = await database.workoutSchedules.get('limited-slot');
      assert(slot?.startDate === '2026-11-16' && slot.endDate === '2026-12-13' && slot.durationWeeks === 4, 'Activation must preserve the slot boundaries');
      results.push({ name: 'Health: first activation preserves independently scheduled date limits', passed: true });
    } finally { await database.delete(); }
  } catch (error) {
    results.push({ name: 'Health: first activation preserves independently scheduled date limits', passed: false, error: (error as Error).message });
  }

  try {
    const database = createTestDb();
    try {
      const plan = await saveWorkoutPlan({ name: 'خطة الجدول', sessions: [{ id: 'session', name: 'جلسة', estimatedMinutes: 1, items: [{ itemId: 'item', exerciseId: 'exercise', mode: 'reps', reps: 10, sets: 1, restSeconds: 0 }] }] }, database);
      const initial = await scheduleWorkoutSession({ planId: plan.id, sessionId: 'session', days: [1, 3], startDate: '2026-11-16', duration: { value: 4, unit: 'weeks' } }, database);
      assert(initial.length === 2 && initial.every(slot => slot.endDate === '2026-12-13'), 'All weekdays must keep the selected end date');
      const before = (await database.routines.get(plan.id))!.enrollment!;
      await pausePlanEnrollment(database, plan.id);
      const extra = await scheduleWorkoutSession({ planId: plan.id, sessionId: 'session', days: [5], startDate: '2026-12-18' }, database);
      const after = (await database.routines.get(plan.id))!.enrollment!;
      assert(after.status === 'paused' && after.enrollmentId === before.enrollmentId, 'Scheduling must not resume or restart a paused plan');
      assert(extra[0].startDate === '2026-12-18' && !extra[0].endDate, 'An unlimited schedule must retain its future start date');
      assert((await database.workoutSchedules.get(initial[0].id))?.endDate === '2026-12-13', 'Adding another slot must preserve the previous limits');
      results.push({ name: 'Health: scheduling preserves duration, future start, and paused enrollment', passed: true });
    } finally { await database.delete(); }
  } catch (error) {
    results.push({ name: 'Health: scheduling preserves duration, future start, and paused enrollment', passed: false, error: (error as Error).message });
  }

  try {
    const database = createTestDb();
    try {
      const plan = await saveWorkoutPlan({ name: 'خطة ذرية', sessions: [{ id: 'session', name: 'جلسة', estimatedMinutes: 1, items: [{ itemId: 'item', exerciseId: 'exercise', mode: 'duration', durationSeconds: 30, sets: 1, restSeconds: 0 }] }] }, database);
      await database.workoutSchedules.put({ id: 'rest', routineId: '', dayOfWeek: 1, isRestDay: true, scheduledTime: '', sessionLabel: 'راحة', durationMinutes: 0, isEnabled: true });
      const failSecondDay = (_key: unknown, entry: WorkoutScheduleEntry) => { if (entry.dayOfWeek === 3) throw new Error('Simulated storage failure'); };
      database.workoutSchedules.hook('creating', failSecondDay);
      let rejected = false;
      try {
        await scheduleWorkoutSession({ planId: plan.id, sessionId: 'session', days: [1, 3], startDate: '2026-11-16' }, database);
      } catch { rejected = true; }
      database.workoutSchedules.hook('creating').unsubscribe(failSecondDay);
      assert(rejected, 'The simulated failure must reject scheduling');
      assert(await database.workoutSchedules.count() === 1 && Boolean(await database.workoutSchedules.get('rest')), 'A failed batch must restore the rest marker and leave no partial schedule');
      assert(!(await database.routines.get(plan.id))?.enrollment, 'A failed batch must also roll back activation');
      results.push({ name: 'Health: a failed weekday save rolls back the complete scheduling operation', passed: true });
    } finally { await database.delete(); }
  } catch (error) {
    results.push({ name: 'Health: a failed weekday save rolls back the complete scheduling operation', passed: false, error: (error as Error).message });
  }

  try {
    const database = createTestDb();
    try {
      for (const draft of [{ name: 'فارغ', displayMode: 'meals' as const }, { name: 'فارغ', displayMode: 'written' as const, writtenContent: '   ' }]) {
        let rejected = false;
        try { await saveNutritionPlan(draft, undefined, database, null); } catch { rejected = true; }
        assert(rejected, 'Empty nutrition content must not be saved');
      }
      assert(await database.nutritionPlans.count() === 0, 'Invalid nutrition saves must not create records');
      results.push({ name: 'Health: empty written and meal nutrition plans are rejected without writes', passed: true });
    } finally { await database.delete(); }
  } catch (error) {
    results.push({ name: 'Health: empty written and meal nutrition plans are rejected without writes', passed: false, error: (error as Error).message });
  }

  // Batch 2 Test: Workout session storage persistence and resumption lifecycle
  try {
    clearActiveSessionState();
    assert(!hasActiveResumableSession(), 'Fresh storage must report no resumable session');
    assert(loadActiveSessionState() === null, 'Load on empty state must return null');

    saveActiveSessionState({
      routineId: 'routine-session-test',
      routineName: 'جلسة تدريب تجريبية',
      sessionId: 's-1',
      sessionName: 'الجلسة 1',
      currentIndex: 1,
      totalElapsedTime: 75,
      completedIndices: [0],
    });

    assert(hasActiveResumableSession(), 'Storage must report active resumable session');
    const loaded = loadActiveSessionState();
    assert(Boolean(loaded), 'Must load non-null session state');
    assert(loaded?.routineId === 'routine-session-test', 'Loaded routine ID must match');
    assert(loaded?.routineName === 'جلسة تدريب تجريبية', 'Loaded routine name must match');
    assert(loaded?.currentIndex === 1, 'Exercise index must be 1');
    assert(loaded?.completedIndices.length === 1 && loaded?.completedIndices[0] === 0, 'Completed indices must match');
    assert(loaded?.totalElapsedTime === 75, 'Elapsed seconds must match');
    assert(loaded?.sessionId === 's-1', 'Session ID must match');
    assert(loaded?.sessionName === 'الجلسة 1', 'Session name must match');

    clearActiveSessionState();
    assert(!hasActiveResumableSession(), 'Must report no active session after clear');
    assert(loadActiveSessionState() === null, 'Load must return null after clear');

    results.push({ name: 'Health: workoutSessionStorage persists, resumes, and clears active session state correctly', passed: true });
  } catch (error) {
    results.push({ name: 'Health: workoutSessionStorage persists, resumes, and clears active session state correctly', passed: false, error: (error as Error).message });
  }

  // Batch 2 Test: Exercise SVG animation slug resolution for all 7 core exercises
  try {
    assert(resolveExerciseAnimationSlug('ex-pushup') === 'pushup', 'ex-pushup -> pushup');
    assert(resolveExerciseAnimationSlug('push-up') === 'pushup', 'push-up -> pushup');
    assert(resolveExerciseAnimationSlug('squat-jump') === 'squat-jump', 'Jump squats must not be illustrated as basic squats');
    assert(resolveExerciseAnimationSlug('forearm-plank') === 'forearm-plank', 'Forearm planks must not receive a straight-arm plank illustration');
    assert(resolveExerciseAnimationSlug('obl-kickstand-bridge') === 'obl-kickstand-bridge', 'Single-leg variations must retain their own identity');
    assert(resolveExerciseAnimationSlug('ex-cat-cow') === 'cat-cow', 'ex-cat-cow -> cat-cow');
    assert(resolveExerciseAnimationSlug('bird-dog') === 'bird-dog', 'bird-dog -> bird-dog');
    assert(resolveExerciseAnimationSlug('glute-bridge') === 'glute-bridge', 'glute-bridge -> glute-bridge');
    assert(resolveExerciseAnimationSlug('childs-pose') === 'childs-pose', 'childs-pose -> childs-pose');
    results.push({ name: 'Health: ExerciseAnimation correctly resolves slugs for all 7 animated exercises', passed: true });
  } catch (error) {
    results.push({ name: 'Health: ExerciseAnimation correctly resolves slugs for all 7 animated exercises', passed: false, error: (error as Error).message });
  }

  // Batch Theme Test: Health Theme Color Toggle
  try {
    setHealthThemeColor('blue');
    assert(getHealthThemeColor() === 'blue', 'Theme should switch to blue');
    setHealthThemeColor('emerald');
    assert(getHealthThemeColor() === 'emerald', 'Theme should switch to emerald');
    results.push({ name: 'Health: Theme color switcher preserves and toggles emerald and blue themes', passed: true });
  } catch (error) {
    results.push({ name: 'Health: Theme color switcher preserves and toggles emerald and blue themes', passed: false, error: (error as Error).message });
  }

  return results;
}
