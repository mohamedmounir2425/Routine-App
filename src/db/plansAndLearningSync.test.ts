import { db, RoutineDatabase } from './database';
import { DEMO_SEED_MARKER, seedDevDemoDatabase } from './devDemoSeed';
import { aggregateTodayFeed } from '../features/today/todayAggregator';
import { getLocalDateString, addDaysToLocalDate } from '../utils/dateUtils';
import { createWorkspaceStorage } from './workspaceScope';
import { calculatePlanProgress, createPlan, deleteMilestone, deletePlan, getPlanNextStep } from './goalPlanQueries';
import { computeBoardDropTaskPatch } from '../features/plans/roadmap/planBoardUtils';
import {
  computeSharedPartnerProgress,
  mapCloudGoalCheckinRow,
  mapCloudGoalTargetRow,
  resolveSharedTargetProgress,
} from '../features/plans/sharing/plansSharingService';
import { classifyCollabEventTier } from './sharing/collabNotificationService';
import {
  computePlanActivityStatus,
  computePlanHealthStatus,
  computePlanWeeklyRhythm,
  resolvePlanSpaces,
  resolveTargetLiveProgress,
} from './goalCrossSpaceBridge';
import {
  getPlanCheckins,
  getPlanTargets,
  incrementGoalTargetValue,
  migrateLegacyPlanMetaToDexie,
  PLANS_V2_META_MIGRATED_KEY,
  saveGoalCheckin,
  saveGoalTarget,
} from './goalTargetsQueries';
import {
  createQuickWishlistItemForPlans,
  linkWishlistItemToPlanOrReward,
  listWishlistItemsForRewards,
  syncVaultToLinkedPlan,
  unlockWishlistRewardsForPlan,
} from './financeBridge';
import {
  getLastWeeklyReviewDate,
  isPlanNudgeSnoozed,
  markWeeklyReviewCompleted,
  snoozePlanNudge,
} from './planMetaStore';
import { workspaceStorage } from './workspaceScope';
import {
  createLearningItem,
  deleteLearningItem,
  getLearningItemsBySpace,
  logLearningProgress,
  setLearningItemStatus,
} from './learningQueries';
import {
  addPlanProofLog,
  deletePlanFinancialMeta,
  getPlanFinancialMeta,
  incrementPlanFinancialAmount,
  savePlanFinancialMeta,
} from './planMetaStore';
import {
  DEMO_ID_PREFIX,
  clearPlansDemoData,
  hasPlansDemoData,
  seedPlansDemoData,
} from './plansDemoData';

interface TestResult {
  name: string;
  passed: boolean;
}

export async function runPlansAndLearningSyncTests(): Promise<TestResult[]> {
  const results: TestResult[] = [];
  const check = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
      results.push({ name, passed: true });
    } catch (error) {
      console.error(`FAIL ${name}:`, error);
      results.push({ name, passed: false });
    }
  };

  await check('Financial goal progress calculates and increments accurately', async () => {
    const plan = await createPlan({
      title: 'شراء عجلة (اختبار)',
      category: 'finance',
      status: 'active',
    });
    try {
      savePlanFinancialMeta(plan.id, { targetAmount: 5000, currentAmount: 1000, currency: 'ج.م' });
      const p1 = await calculatePlanProgress(plan.id);
      if (p1 !== 20) throw new Error(`Expected 20%, got ${p1}%`);

      incrementPlanFinancialAmount(plan.id, 500);
      const p2 = await calculatePlanProgress(plan.id);
      if (p2 !== 30) throw new Error(`Expected 30%, got ${p2}%`);

      const next = await getPlanNextStep(plan.id);
      if (!next || next.kind !== 'financial' || next.meta.currentAmount !== 1500) {
        throw new Error(`Expected financial next step with 1500, got ${JSON.stringify(next)}`);
      }
    } finally {
      await deletePlan(plan.id);
      deletePlanFinancialMeta(plan.id);
    }
  });

  await check('Deleting a plan removes financial meta but preserves linked learning items', async () => {
    const plan = await createPlan({
      title: 'خطة .NET (اختبار)',
      category: 'career',
      status: 'active',
    });
    const course = await createLearningItem({
      itemType: 'course',
      title: 'ASP.NET Core API (اختبار)',
      spaceId: 'work',
      goalPlanId: plan.id,
      totalUnits: 10,
      unitLabel: 'lecture',
    });
    try {
      savePlanFinancialMeta(plan.id, { targetAmount: 1000, currentAmount: 200 });
      await deletePlan(plan.id);

      const metaAfter = getPlanFinancialMeta(plan.id);
      if (metaAfter !== null) throw new Error('Expected financial meta to be deleted');

      const courseAfter = await db.learningItems.get(course.id);
      if (!courseAfter) throw new Error('Expected linked course to be preserved');
      if (courseAfter.goalPlanId !== null) {
        throw new Error(`Expected goalPlanId to be null, got ${courseAfter.goalPlanId}`);
      }
    } finally {
      await deleteLearningItem(course.id);
    }
  });

  await check('Shared learningItems sync bi-directionally across Worship & Plans and contribute to plan progress', async () => {
    const plan = await createPlan({
      title: 'تدبر البقرة (اختبار)',
      category: 'faith',
      status: 'active',
    });
    const worshipCourse = await createLearningItem({
      itemType: 'course',
      title: 'دورة تدبر سورة البقرة (اختبار)',
      spaceId: 'worship',
      goalPlanId: plan.id,
      totalUnits: 4,
      unitLabel: 'lesson',
    });
    const workCourse = await createLearningItem({
      itemType: 'course',
      title: 'دورة C# (اختبار)',
      spaceId: 'work',
      totalUnits: 8,
      unitLabel: 'lecture',
    });
    try {
      const worshipOnly = await getLearningItemsBySpace('worship');
      if (!worshipOnly.some((c) => c.id === worshipCourse.id)) {
        throw new Error('Worship view should see worship course');
      }
      if (worshipOnly.some((c) => c.id === workCourse.id)) {
        throw new Error('Worship view must NOT see work course');
      }

      await logLearningProgress({ learningItemId: worshipCourse.id, unitsCompleted: 2 });
      const prog = await calculatePlanProgress(plan.id);
      if (prog !== 50) throw new Error(`Expected 50% plan progress from linked course, got ${prog}%`);

      await setLearningItemStatus(workCourse.id, 'later');
      const updatedWork = await db.learningItems.get(workCourse.id);
      if (updatedWork?.status !== 'later') {
        throw new Error(`Expected work course status 'later', got ${updatedWork?.status}`);
      }
    } finally {
      await deleteLearningItem(worshipCourse.id);
      await deleteLearningItem(workCourse.id);
      await deletePlan(plan.id);
    }
  });

  await check('Demo data seeder is idempotent and clearing preserves real user records', async () => {
    const realPlan = await createPlan({
      title: 'خطة حقيقية (لا تُمسح)',
      category: 'personal',
      status: 'active',
    });
    try {
      await seedPlansDemoData('2026-12-27');
      await seedPlansDemoData('2026-12-27');

      const hasDemo = await hasPlansDemoData();
      if (!hasDemo) throw new Error('Expected hasPlansDemoData() to be true after seeding');

      const demoPlans = (await db.plans.toArray()).filter((p) => p.id.startsWith(DEMO_ID_PREFIX));
      const demoCourses = (await db.learningItems.toArray()).filter((c) => c.id.startsWith(DEMO_ID_PREFIX));
      const demoTasks = (await db.tasks.toArray()).filter((t) => t.id.startsWith(DEMO_ID_PREFIX));

      if (demoPlans.length !== 6) throw new Error(`Expected 6 demo plans, got ${demoPlans.length}`);
      if (demoCourses.length !== 6) throw new Error(`Expected 6 demo courses, got ${demoCourses.length}`);
      if (demoTasks.length !== 7) throw new Error(`Expected 7 demo tasks, got ${demoTasks.length}`);

      const bikeMeta = getPlanFinancialMeta(`${DEMO_ID_PREFIX}plan_bike`);
      if (!bikeMeta || bikeMeta.targetAmount !== 5000 || bikeMeta.currentAmount !== 1500) {
        throw new Error(`Expected bike financial meta 1500/5000, got ${JSON.stringify(bikeMeta)}`);
      }

      await clearPlansDemoData();
      if (await hasPlansDemoData()) throw new Error('Expected hasPlansDemoData() to be false after clearing');

      const realStillExists = await db.plans.get(realPlan.id);
      if (!realStillExists) throw new Error('Clearing demo data must preserve real user plans');
      if (getPlanFinancialMeta(`${DEMO_ID_PREFIX}plan_bike`) !== null) {
        throw new Error('Expected demo financial meta to be removed');
      }
    } finally {
      await clearPlansDemoData();
      await deletePlan(realPlan.id);
    }
  });

  await check('deletePlan safely unlinks work/home/worship/health/plans tasks & vaults without deleting them', async () => {
    const plan = await createPlan(
      { title: 'خطة للاختبار الآمن', category: 'career', status: 'active' },
      [{ title: 'محطة 1', order: 1 }]
    );
    const msList = await db.planMilestones.where('planId').equals(plan.id).toArray();
    const msId = msList[0].id;
    const nowIso = new Date().toISOString();

    const taskIds = [
      { id: 't_unlink_work', spaceId: 'work' as const },
      { id: 't_unlink_home', spaceId: 'home' as const },
      { id: 't_unlink_worship', spaceId: 'worship' as const },
      { id: 't_unlink_health', spaceId: 'health' as const },
      { id: 't_unlink_plans', spaceId: 'plans' as const },
    ];
    await db.tasks.bulkPut(
      taskIds.map((item) => ({
        id: item.id,
        spaceId: item.spaceId,
        title: `مهمة ${item.spaceId}`,
        priority: 'medium' as const,
        isCompleted: false,
        sourceType: 'plan' as const,
        sourceId: plan.id,
        planId: plan.id,
        milestoneId: msId,
        createdAt: nowIso,
      }))
    );

    const vaultId = 'fvlt_unlink_test';
    await db.financeVaults.put({
      id: vaultId,
      title: 'خزنة مربوطة',
      icon: 'piggy',
      currentAmount: 500,
      targetAmount: 2000,
      monthlyTarget: 0,
      linkedPlanId: plan.id,
      isArchived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const target = await saveGoalTarget({
      planId: plan.id,
      title: 'كتب مقروءة',
      kind: 'number',
      startValue: 0,
      currentValue: 2,
      targetValue: 10,
      unit: 'كتاب',
    });
    const checkin = await saveGoalCheckin({
      planId: plan.id,
      logDate: '2026-12-30',
      kind: 'checkin',
      healthStatus: 'on_track',
      note: 'تحديث أسبوعي',
    });

    try {
      await deletePlan(plan.id);

      // Plan and its owned children MUST be deleted
      if (await db.plans.get(plan.id)) throw new Error('Plan should be deleted');
      if ((await db.planMilestones.where('planId').equals(plan.id).count()) !== 0) {
        throw new Error('Plan milestones should be deleted');
      }
      if (await db.goalTargets.get(target.id)) throw new Error('Plan goalTargets should be deleted');
      if (await db.goalCheckins.get(checkin.id)) throw new Error('Plan goalCheckins should be deleted');

      // Linked tasks across ALL spaces MUST be preserved and unlinked
      for (const item of taskIds) {
        const after = await db.tasks.get(item.id);
        if (!after) throw new Error(`Task ${item.id} (${item.spaceId}) must NOT be deleted!`);
        if (after.planId !== undefined || after.milestoneId !== undefined) {
          throw new Error(`Task ${item.id} must be unlinked from plan & milestone`);
        }
        if (after.sourceType !== 'manual') {
          throw new Error(`Task ${item.id} sourceType should reset to manual`);
        }
      }

      // Linked finance vault MUST be preserved and unlinked
      const vaultAfter = await db.financeVaults.get(vaultId);
      if (!vaultAfter) throw new Error('Linked finance vault must NOT be deleted');
      if (vaultAfter.linkedPlanId !== null) {
        throw new Error(`Expected linkedPlanId null, got ${vaultAfter.linkedPlanId}`);
      }
    } finally {
      await db.tasks.bulkDelete(taskIds.map((t) => t.id));
      await db.financeVaults.delete(vaultId);
    }
  });

  await check('migrateLegacyPlanMetaToDexie migrates financial meta & proof logs idempotently', async () => {
    const plan = await createPlan({
      title: 'خطة ترحيل قديمة',
      category: 'finance',
      status: 'active',
    });
    const nowIso = new Date().toISOString();
    const vaultId = 'fvlt_mig_test';
    try {
      workspaceStorage.removeItem(PLANS_V2_META_MIGRATED_KEY);
      savePlanFinancialMeta(plan.id, { targetAmount: 10000, currentAmount: 2500, currency: 'ج.م' });
      addPlanProofLog({
        planId: plan.id,
        stepTitle: 'خطوة قديمة',
        note: 'أنجزت جزءاً مهماً',
        durationMinutes: 30,
        pointsAwarded: 30,
        logDate: '2026-12-28',
      });
      await db.financeVaults.put({
        id: vaultId,
        title: 'خزنة الترحيل',
        icon: 'piggy',
        currentAmount: 2500,
        targetAmount: 10000,
        monthlyTarget: 0,
        linkedPlanId: plan.id,
        isArchived: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      const first = await migrateLegacyPlanMetaToDexie({ force: true });
      const second = await migrateLegacyPlanMetaToDexie();

      const targets = await getPlanTargets(plan.id);
      const checkins = await getPlanCheckins(plan.id);

      if (first.migratedTargets !== 1 || first.migratedCheckins < 1) {
        throw new Error(`Expected migration counts, got ${JSON.stringify(first)}`);
      }
      if (second.migratedTargets !== 0 || second.migratedCheckins !== 0) {
        throw new Error(`Second migration run must be no-op, got ${JSON.stringify(second)}`);
      }
      if (targets.length !== 1 || targets[0].linkedVaultId !== vaultId || targets[0].currentValue !== 2500) {
        throw new Error(`Unexpected migrated target: ${JSON.stringify(targets)}`);
      }
      if (checkins.length < 1 || checkins[0].kind !== 'focus') {
        throw new Error(`Unexpected migrated checkin: ${JSON.stringify(checkins)}`);
      }
    } finally {
      await deletePlan(plan.id);
      await db.financeVaults.delete(vaultId);
      workspaceStorage.removeItem(PLANS_V2_META_MIGRATED_KEY);
    }
  });

  await check('GoalTarget live resolution across all 5 kinds + calculatePlanProgress + syncVaultToLinkedPlan', async () => {
    const plan = await createPlan({
      title: 'خطة شاملة متعددة المقاييس',
      category: 'career',
      status: 'active',
    });
    const nowIso = '2026-12-30T10:00:00.000Z';
    const projId = 'proj_gt_test';
    const vaultId = 'fvlt_gt_test';
    let courseId = '';
    try {
      await db.projects.put({
        id: projId,
        spaceId: 'work',
        title: 'مشروع العمل المربوط',
        status: 'in_progress',
        steps: [
          { id: 's1', title: '1', isCompleted: true, order: 1 },
          { id: 's2', title: '2', isCompleted: false, order: 2 },
        ],
        createdAt: nowIso,
      });
      await db.financeVaults.put({
        id: vaultId,
        title: 'صندوق التطوير',
        icon: 'wallet',
        currentAmount: 500,
        targetAmount: 1000,
        monthlyTarget: 0,
        linkedPlanId: plan.id,
        isArchived: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      const course = await createLearningItem({
        itemType: 'course',
        title: 'دورة Architecture',
        spaceId: 'work',
        goalPlanId: plan.id,
        totalUnits: 10,
        unitLabel: 'lecture',
      });
      courseId = course.id;
      const testTodayStr = getLocalDateString();
      const testYesterdayStr = addDaysToLocalDate(testTodayStr, -1);
      await logLearningProgress({ learningItemId: course.id, unitsCompleted: 5, logDate: testTodayStr });

      const [beforeWorkoutCount] = await Promise.all([
        resolveTargetLiveProgress(
          {
            id: 'tmp_probe',
            planId: plan.id,
            title: 'probe',
            kind: 'habit_signal',
            startValue: 0,
            currentValue: 0,
            targetValue: 2,
            habitSignalSource: 'health_workouts',
            habitWindowDays: 7,
            sortOrder: 0,
            createdAt: nowIso,
            updatedAt: nowIso,
          },
          testTodayStr
        ).then((r) => r.current),
      ]);
      await db.workoutLogs.put({
        id: 'wl_gt_test',
        routineId: 'r1',
        routineName: 'Back',
        completedAt: `${testYesterdayStr}T18:00:00.000Z`,
        durationMinutes: 20,
        exercisesCompleted: 4,
        totalExercises: 4,
      });

      const tNum = await saveGoalTarget({
        planId: plan.id,
        title: 'كتب',
        kind: 'number',
        startValue: 0,
        currentValue: 5,
        targetValue: 10,
        unit: 'كتاب',
      });
      await syncVaultToLinkedPlan((await db.financeVaults.get(vaultId))!, 'ج.م');
      const tProj = await saveGoalTarget({
        planId: plan.id,
        title: 'إنجاز مشروع العمل',
        kind: 'linked_project',
        startValue: 0,
        currentValue: 0,
        targetValue: 1,
        linkedProjectId: projId,
      });
      const tLearn = await saveGoalTarget({
        planId: plan.id,
        title: 'الدورة',
        kind: 'linked_learning',
        startValue: 0,
        currentValue: 0,
        targetValue: 10,
        linkedLearningId: course.id,
      });
      const habitTargetTotal = (beforeWorkoutCount + 1) * 2;
      const tHabit = await saveGoalTarget({
        planId: plan.id,
        title: 'تمارين الأسبوع',
        kind: 'habit_signal',
        startValue: 0,
        currentValue: 0,
        targetValue: habitTargetTotal,
        habitSignalSource: 'health_workouts',
        habitWindowDays: 7,
      });

      const [rNum, rProj, rLearn, rHabit] = await Promise.all([
        resolveTargetLiveProgress(tNum, testTodayStr),
        resolveTargetLiveProgress(tProj, testTodayStr),
        resolveTargetLiveProgress(tLearn, testTodayStr),
        resolveTargetLiveProgress(tHabit, testTodayStr),
      ]);

      const planTargets = await getPlanTargets(plan.id);
      const currencySynced = planTargets.find((t) => t.kind === 'currency' && t.linkedVaultId === vaultId);
      if (!currencySynced || currencySynced.currentValue !== 500) {
        throw new Error(`Expected synced currency GoalTarget 500, got ${JSON.stringify(currencySynced)}`);
      }
      if (rNum.percent !== 50 || rProj.percent !== 50 || rLearn.percent !== 50 || rHabit.percent !== 50) {
        throw new Error(`Expected all 50%, got ${JSON.stringify({ rNum, rProj, rLearn, rHabit })}`);
      }

      const overallPct = await calculatePlanProgress(plan.id);
      if (overallPct !== 50) {
        throw new Error(`Expected overall plan progress 50%, got ${overallPct}%`);
      }
    } finally {
      await deletePlan(plan.id);
      await db.projects.delete(projId);
      await db.financeVaults.delete(vaultId);
      await db.workoutLogs.delete('wl_gt_test');
      if (courseId) await deleteLearningItem(courseId);
    }
  });

  await check('computePlanWeeklyRhythm and computePlanHealthStatus compute deterministically', async () => {
    const plan = {
      id: 'p_rhythm',
      title: 'خطة إيقاع',
      category: 'career' as const,
      status: 'active' as const,
      startDate: '2026-12-01',
      targetDate: '2026-12-31',
      weeklyTargetMinutes: 180,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };

    const rhythm = computePlanWeeklyRhythm({
      plan,
      todayStr: '2026-12-30',
      tasks: [
        {
          id: 'tk1',
          spaceId: 'work',
          planId: plan.id,
          title: 'Work',
          priority: 'high',
          isCompleted: false,
          focusSessions: [
            {
              id: 'fs1',
              taskId: 'tk1',
              startedAt: '2026-12-29T10:00:00Z',
              endedAt: '2026-12-29T10:45:00Z',
              durationMinutes: 45,
              createdAt: '2026-12-29T10:45:00Z',
            },
          ],
          createdAt: '2026-12-29T10:00:00Z',
        },
      ],
      checkins: [
        {
          id: 'gc1',
          planId: plan.id,
          logDate: '2026-12-30',
          kind: 'focus',
          note: 'session',
          durationMinutes: 45,
          createdAt: '2026-12-30T10:00:00Z',
        },
      ],
    });
    if (rhythm.loggedMinutes !== 90 || rhythm.percent !== 50 || !rhythm.hasTarget) {
      throw new Error(`Unexpected rhythm: ${JSON.stringify(rhythm)}`);
    }

    const onTrack = computePlanHealthStatus(plan, 95, '2026-12-30');
    const atRisk = computePlanHealthStatus(plan, 75, '2026-12-30');
    const offTrack = computePlanHealthStatus(plan, 20, '2026-12-30');
    const noDate = computePlanHealthStatus({ ...plan, targetDate: undefined }, 10, '2026-12-30');
    if (onTrack !== 'on_track' || atRisk !== 'at_risk' || offTrack !== 'off_track' || noDate !== null) {
      throw new Error(`Unexpected health statuses: ${JSON.stringify({ onTrack, atRisk, offTrack, noDate })}`);
    }
  });

  await check('seedDevDemoDatabase seeds Plans OS v2 cross-linked goals across all horizons and target kinds', async () => {
    const demoDb = new RoutineDatabase('plans-v2-demo-verify');
    await demoDb.open();
    const demoStorage = createWorkspaceStorage('user:plans-v2-demo-verify', localStorage);
    demoStorage.clear();
    try {
      if (DEMO_SEED_MARKER !== 'lifeos_dev_demo_seeded_v4') {
        throw new Error(`Expected DEMO_SEED_MARKER v4, got ${DEMO_SEED_MARKER}`);
      }
      await seedDevDemoDatabase(demoDb, { force: true, storage: demoStorage });

      const plans = await demoDb.plans.toArray();
      const targets = await demoDb.goalTargets.toArray();
      const milestones = await demoDb.planMilestones.toArray();
      const checkins = await demoDb.goalCheckins.toArray();
      const vault = await demoDb.financeVaults.get('demo_vault_emergency');
      const dotnet = await demoDb.learningItems.get('demo_learn_dotnet');

      const quarterActive = plans.filter((p) => p.horizon === 'quarter' && p.status === 'active');
      const yearActive = plans.filter((p) => p.horizon === 'year' && p.status === 'active');
      const ambitions = plans.filter((p) => p.horizon === 'ambition' && p.status === 'paused');

      if (quarterActive.length !== 3) throw new Error(`Expected 3 quarter goals, got ${quarterActive.length}`);
      if (yearActive.length !== 1) throw new Error(`Expected 1 year goal, got ${yearActive.length}`);
      if (ambitions.length < 3) throw new Error(`Expected >= 3 ambitions, got ${ambitions.length}`);

      const asmaaCourse = await demoDb.learningItems.get('demo_learn_asmaa');
      const duaCourse = await demoDb.learningItems.get('demo_learn_dua');
      const hifz1 = await demoDb.quranHifzTracker.get('demo_hifz_baqarah_1');
      const cloudAmbition = await demoDb.plans.get('demo_ambition_cloud');
      const bikeVault = await demoDb.financeVaults.get('demo_vault_bike');
      if (!asmaaCourse) throw new Error('Expected demo_learn_asmaa');
      if (!duaCourse || duaCourse.status !== 'later') throw new Error('Expected demo_learn_dua with status later');
      if (!hifz1) throw new Error('Expected demo_hifz_baqarah_1');
      if (!cloudAmbition) throw new Error('Expected demo_ambition_cloud');
      if (!bikeVault) throw new Error('Expected demo_vault_bike');

      const kinds = new Set(targets.map((t) => t.kind));
      for (const required of ['number', 'currency', 'linked_project', 'linked_learning', 'habit_signal']) {
        if (!kinds.has(required as never)) throw new Error(`Missing target kind: ${required}`);
      }

      const linkedProjectIds = new Set(
        targets.filter((t) => t.kind === 'linked_project').map((t) => t.linkedProjectId)
      );
      if (!linkedProjectIds.has('demo_proj_admin') || !linkedProjectIds.has('demo_proj_home_kitchen')) {
        throw new Error(`Expected links to demo_proj_admin and demo_proj_home_kitchen, got ${Array.from(linkedProjectIds).join(',')}`);
      }
      if (!vault || !dotnet) throw new Error('Expected demo_vault_emergency and demo_learn_dotnet to exist');
      if (milestones.length < 8) throw new Error(`Expected >= 8 milestones, got ${milestones.length}`);
      if (checkins.length < 5) throw new Error(`Expected >= 5 checkins, got ${checkins.length}`);

      // Verify idle drift plan & linked finance wishlist items for UX redesign demo
      const todayStr = getLocalDateString();
      const finPlan = await demoDb.plans.get('demo_plan_finance_reserve');
      const finTasks = (await demoDb.tasks.toArray()).filter((t) => t.planId === 'demo_plan_finance_reserve');
      const finMs = milestones.filter((m) => m.planId === 'demo_plan_finance_reserve');
      const finCheckins = checkins.filter((c) => c.planId === 'demo_plan_finance_reserve');
      if (!finPlan) throw new Error('Expected demo_plan_finance_reserve');
      const finActivity = computePlanActivityStatus({
        plan: finPlan,
        milestones: finMs,
        tasks: finTasks,
        checkins: finCheckins,
        todayStr,
      });
      if (!finActivity.isIdle || finActivity.idleDays < 4) {
        throw new Error(`Expected finance plan idle >= 4 days, got ${JSON.stringify(finActivity)}`);
      }
      const kbWish = await demoDb.financeWishlist.get('demo_wish_keyboard');
      const bikeWish = await demoDb.financeWishlist.get('demo_wish_bike');
      if (!kbWish || !bikeWish) throw new Error('Expected demo_wish_keyboard and demo_wish_bike');
    } finally {
      demoStorage.clear();
      await demoDb.delete();
    }
  });

  await check('Completing a linked Work task dynamically increases Goal progress and Today widget enriches health + rhythm', async () => {
    const todayStr = getLocalDateString();
    const startStr = addDaysToLocalDate(todayStr, -30);
    const targetStr = addDaysToLocalDate(todayStr, 60);
    const projId = 'proj_p2_live_test';
    const plan = await createPlan({
      title: 'هدف تكامل العمل (اختبار)',
      category: 'career',
      horizon: 'quarter',
      status: 'active',
      startDate: startStr,
      targetDate: targetStr,
      weeklyTargetMinutes: 120,
    });

    const nowIso = new Date().toISOString();
    await db.projects.put({
      id: projId,
      spaceId: 'work',
      title: 'مشروع اختبار التحديث الحي',
      status: 'in_progress',
      steps: [],
      createdAt: nowIso,
    });
    await db.tasks.bulkPut([
      { id: 't_p2_1', spaceId: 'work', projectId: projId, title: 'مهمة 1', priority: 'medium', isCompleted: true, completedAt: nowIso, createdAt: nowIso },
      { id: 't_p2_2', spaceId: 'work', projectId: projId, title: 'مهمة 2', priority: 'medium', isCompleted: false, createdAt: nowIso },
      { id: 't_p2_3', spaceId: 'work', projectId: projId, title: 'مهمة 3', priority: 'medium', isCompleted: false, createdAt: nowIso },
      { id: 't_p2_4', spaceId: 'work', projectId: projId, title: 'مهمة 4', priority: 'medium', isCompleted: false, createdAt: nowIso },
      {
        id: 't_p2_focus',
        spaceId: 'plans',
        planId: plan.id,
        title: 'مهمة تركيز مرتبطة',
        priority: 'high',
        isCompleted: false,
        focusSessions: [
          {
            id: 'fs_p2_1',
            taskId: 't_p2_focus',
            startedAt: `${todayStr}T10:00:00.000Z`,
            endedAt: `${todayStr}T11:00:00.000Z`,
            durationMinutes: 60,
            createdAt: `${todayStr}T11:00:00.000Z`,
          },
        ],
        createdAt: nowIso,
      },
    ]);
    await saveGoalTarget({
      planId: plan.id,
      title: 'تقدم مشروع العمل',
      kind: 'linked_project',
      linkedProjectId: projId,
      startValue: 0,
      currentValue: 0,
      targetValue: 1,
    });

    try {
      const before = await calculatePlanProgress(plan.id);
      if (before !== 25) throw new Error(`Expected 25% before completion, got ${before}%`);

      // Complete 2nd work task -> progress should jump to 50%
      await db.tasks.update('t_p2_2', { isCompleted: true, completedAt: nowIso });
      const after = await calculatePlanProgress(plan.id);
      if (after !== 50) throw new Error(`Expected 50% after completion, got ${after}%`);

      // Verify exact health state ratios matching devDemoSeed.ts
      const hOnTrack = computePlanHealthStatus(
        { ...plan, startDate: addDaysToLocalDate(todayStr, -30), targetDate: addDaysToLocalDate(todayStr, 60) },
        60,
        todayStr
      );
      const hAtRisk = computePlanHealthStatus(
        { ...plan, startDate: addDaysToLocalDate(todayStr, -45), targetDate: addDaysToLocalDate(todayStr, 45) },
        35,
        todayStr
      );
      const hOffTrack = computePlanHealthStatus(
        { ...plan, startDate: addDaysToLocalDate(todayStr, -60), targetDate: addDaysToLocalDate(todayStr, 30) },
        31,
        todayStr
      );
      if (hOnTrack !== 'on_track' || hAtRisk !== 'at_risk' || hOffTrack !== 'off_track') {
        throw new Error(`Expected on_track/at_risk/off_track, got ${hOnTrack}/${hAtRisk}/${hOffTrack}`);
      }

      // Verify Today aggregator enriches ActivePlanSummary
      const todayFeed = await aggregateTodayFeed({
        customDateStr: todayStr,
        preferences: {
          showWorship: false,
          showHealth: false,
          showWork: false,
          showHome: false,
          showPlans: true,
        },
      });
      const summary = todayFeed.activePlansSummary.find((p) => p.id === plan.id);
      if (!summary) throw new Error('Expected plan inside activePlansSummary');
      if (summary.healthStatus !== 'on_track') throw new Error(`Expected on_track, got ${summary.healthStatus}`);
      if (summary.weeklyLoggedMinutes !== 60 || summary.weeklyTargetMinutes !== 120) {
        throw new Error(`Expected 60/120 weekly mins, got ${summary.weeklyLoggedMinutes}/${summary.weeklyTargetMinutes}`);
      }
      if (!summary.nextTargetLabel) throw new Error('Expected nextTargetLabel to be populated');
    } finally {
      await deletePlan(plan.id);
      await db.projects.delete(projId);
      await db.tasks.bulkDelete(['t_p2_1', 't_p2_2', 't_p2_3', 't_p2_4', 't_p2_focus']);
    }
  });

  await check('deleteMilestone safely unlinks child tasks and strips sibling dependencies', async () => {
    const plan = await createPlan(
      { title: 'هدف اختبار حذف المحطة', category: 'career', status: 'active' },
      [
        { id: 'ms_del_1', title: 'محطة 1', order: 1 },
        { id: 'ms_del_2', title: 'محطة 2', order: 2, dependsOnMilestoneIds: ['ms_del_1'] },
      ]
    );
    const nowIso = new Date().toISOString();
    await db.tasks.put({
      id: 'task_ms_del_keep',
      spaceId: 'work',
      planId: plan.id,
      milestoneId: 'ms_del_1',
      title: 'مهمة يجب بقاؤها',
      priority: 'medium',
      isCompleted: false,
      createdAt: nowIso,
    });
    try {
      await deleteMilestone('ms_del_1');

      const deletedMs = await db.planMilestones.get('ms_del_1');
      if (deletedMs) throw new Error('Expected ms_del_1 to be deleted');

      const survivingTask = await db.tasks.get('task_ms_del_keep');
      if (!survivingTask) throw new Error('Expected linked task to be preserved');
      if (survivingTask.milestoneId !== undefined) {
        throw new Error(`Expected milestoneId to be unlinked, got ${survivingTask.milestoneId}`);
      }

      const sibling = await db.planMilestones.get('ms_del_2');
      if (sibling?.dependsOnMilestoneIds?.includes('ms_del_1')) {
        throw new Error('Expected ms_del_1 removed from sibling dependsOnMilestoneIds');
      }
    } finally {
      await deletePlan(plan.id);
      await db.tasks.delete('task_ms_del_keep');
    }
  });

  await check('GoalCheckin persists and computeBoardDropTaskPatch updates status & plan progress', async () => {
    const todayStr = getLocalDateString();
    const plan = await createPlan({
      title: 'هدف لوحة السحب والإفلات (اختبار)',
      category: 'personal',
      horizon: 'quarter',
      status: 'active',
    });
    const nowIso = new Date().toISOString();
    const baseTask = {
      id: 'task_dnd_p3',
      spaceId: 'plans' as const,
      planId: plan.id,
      title: 'مهمة قابلة للسحب',
      priority: 'medium' as const,
      status: 'TODO' as const,
      isCompleted: false,
      createdAt: nowIso,
    };
    await db.tasks.put(baseTask);
    try {
      await saveGoalCheckin({
        planId: plan.id,
        logDate: todayStr,
        kind: 'checkin',
        healthStatus: 'at_risk',
        progressPercent: 0,
        note: 'ملاحظة متابعة أسبوعية',
      });
      const checkins = await getPlanCheckins(plan.id);
      if (checkins.length !== 1 || checkins[0].healthStatus !== 'at_risk') {
        throw new Error(`Expected 1 at_risk checkin, got ${JSON.stringify(checkins)}`);
      }

      const inProg = computeBoardDropTaskPatch(baseTask, 'in_progress', nowIso);
      if (inProg.status !== 'IN_PROGRESS' || inProg.isCompleted) {
        throw new Error(`Expected IN_PROGRESS/open, got ${inProg.status}/${inProg.isCompleted}`);
      }

      const done = computeBoardDropTaskPatch(inProg, 'done', nowIso);
      if (done.status !== 'DONE' || !done.isCompleted || !done.completedAt) {
        throw new Error(`Expected DONE/completed, got ${JSON.stringify(done)}`);
      }
      await db.tasks.put(done);
      const pctDone = await calculatePlanProgress(plan.id);
      if (pctDone !== 100) throw new Error(`Expected 100% progress, got ${pctDone}%`);

      const reopened = computeBoardDropTaskPatch(done, 'todo', nowIso);
      if (reopened.status !== 'TODO' || reopened.isCompleted || reopened.completedAt !== undefined) {
        throw new Error(`Expected TODO/reopened, got ${JSON.stringify(reopened)}`);
      }
    } finally {
      await deletePlan(plan.id);
      await db.tasks.delete('task_dnd_p3');
    }
  });

  await check('incrementGoalTargetValue uses live FinanceVault balance as base and links vault.linkedPlanId', async () => {
    const nowIso = new Date().toISOString();
    const vaultId = 'fvlt_bugfix_test';
    const plan = await createPlan({
      title: 'هدف إصلاح مزامنة الخزنة',
      category: 'finance',
      status: 'active',
    });
    await db.financeVaults.put({
      id: vaultId,
      title: 'خزنة اختبار',
      icon: '🛡️',
      currentAmount: 1000,
      targetAmount: 10000,
      monthlyTarget: 1000,
      linkedPlanId: null,
      isArchived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    try {
      const target = await saveGoalTarget({
        planId: plan.id,
        title: 'هدف خزنة اختبار',
        kind: 'currency',
        linkedVaultId: vaultId,
        currency: 'ج.م',
        startValue: 0,
        currentValue: 1000,
        targetValue: 10000,
      });

      const linkedVaultAfterSave = await db.financeVaults.get(vaultId);
      if (linkedVaultAfterSave?.linkedPlanId !== plan.id) {
        throw new Error(`Expected vault.linkedPlanId=${plan.id}, got ${linkedVaultAfterSave?.linkedPlanId}`);
      }

      // Simulate deposit inside Finance space leaving target.currentValue stale at 1000
      await db.financeVaults.update(vaultId, { currentAmount: 2500 });

      const updatedTarget = await incrementGoalTargetValue(target.id, 500);
      const updatedVault = await db.financeVaults.get(vaultId);
      if (updatedTarget?.currentValue !== 3000 || updatedVault?.currentAmount !== 3000) {
        throw new Error(`Expected 3000/3000, got target=${updatedTarget?.currentValue} vault=${updatedVault?.currentAmount}`);
      }
    } finally {
      await deletePlan(plan.id);
      await db.financeVaults.delete(vaultId);
    }
  });

  await check('computePlanActivityStatus, resolvePlanSpaces, snoozePlanNudge, and Finance Wishlist bridge work cleanly', async () => {
    const todayStr = getLocalDateString();
    const fiveDaysAgo = addDaysToLocalDate(todayStr, -5);
    const plan = await createPlan({
      title: 'خطة اختبار الذكاء والمكافآت',
      category: 'finance',
      status: 'active',
      startDate: fiveDaysAgo,
    });
    const wish = await createQuickWishlistItemForPlans({
      title: 'أمنية اختبارية',
      estimatedPrice: 1200,
      linkedPlanId: plan.id,
      rewardTrigger: 'عند إتمام الخطة',
    });
    try {
      const idleStatus = computePlanActivityStatus({
        plan,
        milestones: [],
        tasks: [],
        checkins: [],
        todayStr,
      });
      if (!idleStatus.isIdle || idleStatus.idleDays !== 5) {
        throw new Error(`Expected idle 5 days, got ${JSON.stringify(idleStatus)}`);
      }

      snoozePlanNudge(plan.id, 2);
      if (!isPlanNudgeSnoozed(plan.id)) throw new Error('Expected plan nudge to be snoozed');

      const projMap = new Map([
        [
          'p_home_1',
          { id: 'p_home_1', spaceId: 'home' as const, title: 'مطبخ', status: 'in_progress' as const, steps: [], createdAt: todayStr },
        ],
      ]);
      const resolvedSpaces = resolvePlanSpaces({
        plan,
        targets: [
          {
            id: 'gt_sp_1',
            planId: plan.id,
            title: 'مشروع منزلي',
            kind: 'linked_project',
            linkedProjectId: 'p_home_1',
            startValue: 0,
            currentValue: 0,
            targetValue: 1,
            sortOrder: 1,
            createdAt: todayStr,
            updatedAt: todayStr,
          },
        ],
        tasks: [],
        projectsById: projMap,
      });
      if (resolvedSpaces.primarySpace !== 'finance' || !resolvedSpaces.linkedSpaces.includes('home')) {
        throw new Error(`Unexpected spaces resolution: ${JSON.stringify(resolvedSpaces)}`);
      }

      await linkWishlistItemToPlanOrReward({ itemId: wish.id, rewardTrigger: 'شرط محدث' });
      const unlockedCount = await unlockWishlistRewardsForPlan(plan.id);
      if (unlockedCount !== 1) throw new Error(`Expected 1 unlocked wishlist item, got ${unlockedCount}`);
      const list = await listWishlistItemsForRewards();
      const reloaded = list.find((i) => i.id === wish.id);
      if (!reloaded?.rewardUnlocked || reloaded.rewardTrigger !== 'شرط محدث') {
        throw new Error(`Unexpected wishlist item after unlock: ${JSON.stringify(reloaded)}`);
      }
    } finally {
      await deletePlan(plan.id);
      await db.financeWishlist.delete(wish.id);
    }
  });

  await check('Shared targets & check-ins mapping, progress calculation, and collab notification tier work accurately', async () => {
    const mappedTarget = mapCloudGoalTargetRow({
      id: 'gt_shared_1',
      plan_id: 'plan_shared_1',
      title: 'حفظ صفحات',
      kind: 'number',
      start_value: 10,
      current_value: 35,
      target_value: 60,
      unit: 'صفحة',
      currency: null,
      linked_project_id: null,
      linked_learning_id: null,
      linked_vault_id: null,
      habit_signal_source: null,
      habit_window_days: null,
      sort_order: 2,
      created_at: '2026-12-20T10:00:00.000Z',
      updated_at: '2026-12-30T10:00:00.000Z',
    });
    if (
      mappedTarget.planId !== 'plan_shared_1' ||
      mappedTarget.startValue !== 10 ||
      mappedTarget.currentValue !== 35 ||
      mappedTarget.targetValue !== 60 ||
      mappedTarget.unit !== 'صفحة' ||
      mappedTarget.sortOrder !== 2
    ) {
      throw new Error(`Unexpected mapped target: ${JSON.stringify(mappedTarget)}`);
    }

    const numProg = resolveSharedTargetProgress(mappedTarget);
    if (numProg.percent !== 50 || numProg.subtitle !== '35 / 60 صفحة') {
      throw new Error(`Unexpected number target progress: ${JSON.stringify(numProg)}`);
    }

    const currencyTarget = mapCloudGoalTargetRow({
      id: 'gt_shared_2',
      plan_id: 'plan_shared_1',
      title: 'ادخار',
      kind: 'currency',
      start_value: 0,
      current_value: 3000,
      target_value: 6000,
      currency: 'ج.م',
      sort_order: 1,
      created_at: '2026-12-20T10:00:00.000Z',
      updated_at: '2026-12-30T10:00:00.000Z',
    });
    const curProg = resolveSharedTargetProgress(currencyTarget);
    if (curProg.percent !== 50 || !curProg.subtitle?.includes('3,000 / 6,000')) {
      throw new Error(`Unexpected currency target progress: ${JSON.stringify(curProg)}`);
    }

    const mappedCheckin = mapCloudGoalCheckinRow({
      id: 'gc_shared_1',
      plan_id: 'plan_shared_1',
      log_date: '2026-12-30',
      kind: 'checkin',
      health_status: 'at_risk',
      progress_percent: 50,
      step_title: null,
      note: 'نحتاج تركيز أكثر هذا الأسبوع',
      duration_minutes: null,
      points_awarded: null,
      created_at: '2026-12-30T12:00:00.000Z',
    });
    if (
      mappedCheckin.planId !== 'plan_shared_1' ||
      mappedCheckin.logDate !== '2026-12-30' ||
      mappedCheckin.healthStatus !== 'at_risk' ||
      mappedCheckin.progressPercent !== 50 ||
      mappedCheckin.note !== 'نحتاج تركيز أكثر هذا الأسبوع'
    ) {
      throw new Error(`Unexpected mapped checkin: ${JSON.stringify(mappedCheckin)}`);
    }

    // Prefer measurable targets over milestones/tasks
    const msDone = [
      { id: 'ms1', planId: 'plan_shared_1', title: 'm1', order: 1, isCompleted: true },
    ];
    const progressWithTargets = computeSharedPartnerProgress([mappedTarget, currencyTarget], msDone, []);
    if (progressWithTargets !== 50) {
      throw new Error(`Expected 50% from targets (preferred over 100% milestone), got ${progressWithTargets}`);
    }
    const progressFallbackMs = computeSharedPartnerProgress([], msDone, []);
    if (progressFallbackMs !== 100) {
      throw new Error(`Expected 100% fallback from milestone, got ${progressFallbackMs}`);
    }
    const progressFallbackTasks = computeSharedPartnerProgress(
      [],
      [],
      [
        { id: 't1', spaceId: 'plans', title: 't1', priority: 'medium', isCompleted: true, createdAt: '2026-12-30' },
        { id: 't2', spaceId: 'plans', title: 't2', priority: 'medium', isCompleted: false, createdAt: '2026-12-30' },
      ]
    );
    if (progressFallbackTasks !== 50) {
      throw new Error(`Expected 50% fallback from tasks, got ${progressFallbackTasks}`);
    }

    if (classifyCollabEventTier({ kind: 'plan_checkin_added', detail: 'تحديث جديد' }) !== 'milestone') {
      throw new Error('Expected plan_checkin_added to classify as milestone tier');
    }
  });

  await check('Guided weekly goal check-in saves multiple check-ins and marks weekly review date', async () => {
    const todayStr = getLocalDateString();
    const prevReview = getLastWeeklyReviewDate();
    const p1 = await createPlan({ title: 'هدف مراجعة 1', category: 'career', horizon: 'quarter', status: 'active' });
    const p2 = await createPlan({ title: 'هدف مراجعة 2', category: 'faith', horizon: 'quarter', status: 'active' });
    try {
      await saveGoalCheckin({
        planId: p1.id,
        logDate: todayStr,
        kind: 'checkin',
        healthStatus: 'on_track',
        progressPercent: 60,
        note: 'أنجزنا مرحلة Web API بالكامل',
      });
      await saveGoalCheckin({
        planId: p2.id,
        logDate: todayStr,
        kind: 'checkin',
        healthStatus: 'at_risk',
        progressPercent: 30,
        note: 'نحتاج تثبيت وقت المراجعة الصباحية',
      });
      markWeeklyReviewCompleted(todayStr);

      const c1 = await getPlanCheckins(p1.id);
      const c2 = await getPlanCheckins(p2.id);
      if (c1.length !== 1 || c1[0].healthStatus !== 'on_track' || !c1[0].note.includes('Web API')) {
        throw new Error(`Unexpected check-ins for p1: ${JSON.stringify(c1)}`);
      }
      if (c2.length !== 1 || c2[0].healthStatus !== 'at_risk' || c2[0].progressPercent !== 30) {
        throw new Error(`Unexpected check-ins for p2: ${JSON.stringify(c2)}`);
      }
      if (getLastWeeklyReviewDate() !== todayStr) {
        throw new Error(`Expected weekly review date ${todayStr}, got ${getLastWeeklyReviewDate()}`);
      }
    } finally {
      await deletePlan(p1.id);
      await deletePlan(p2.id);
      if (prevReview === null) {
        workspaceStorage.removeItem('lifeos_last_weekly_review_v1');
      } else {
        workspaceStorage.setItem('lifeos_last_weekly_review_v1', prevReview);
      }
    }
  });

  await check('audit Block A regressions: multi-vault target isolation, fard-only prayer signal, non-NaN idle days, shared partner progress', async () => {
    const todayStr = getLocalDateString();
    const plan = await createPlan({
      title: 'خطة اختبار تعدد الخزائن',
      category: 'finance',
      status: 'active',
      startDate: '',
    });
    const v1 = `v_audit_1_${Date.now()}`;
    const v2 = `v_audit_2_${Date.now()}`;
    const orphanVaultId = `v_orphan_${Date.now()}`;
    try {
      // Empty startDate must never yield NaN idleDays
      const activity = computePlanActivityStatus({
        plan,
        milestones: [],
        tasks: [],
        checkins: [],
        todayStr,
      });
      if (!Number.isFinite(activity.idleDays) || Number.isNaN(activity.idleDays)) {
        throw new Error(`Expected finite idleDays, got ${activity.idleDays}`);
      }

      // Multi-vault sync must create TWO separate currency targets without overwriting
      await syncVaultToLinkedPlan(
        { id: v1, title: 'خزنة 1', currentAmount: 1000, targetAmount: 5000, monthlyTarget: 500, linkedPlanId: plan.id, iconKey: 'bike', createdAt: todayStr, updatedAt: todayStr },
        'ج.م'
      );
      await syncVaultToLinkedPlan(
        { id: v2, title: 'خزنة 2', currentAmount: 2000, targetAmount: 10000, monthlyTarget: 1000, linkedPlanId: plan.id, iconKey: 'shield', createdAt: todayStr, updatedAt: todayStr },
        'ج.م'
      );
      const targets = await db.goalTargets.where('planId').equals(plan.id).toArray();
      if (targets.length !== 2) {
        throw new Error(`Expected 2 separate currency targets for 2 vaults, got ${targets.length}`);
      }

      // Orphan planId must not create GoalTarget
      await syncVaultToLinkedPlan(
        { id: orphanVaultId, title: 'خزنة يتيمة', currentAmount: 500, targetAmount: 1000, monthlyTarget: 100, linkedPlanId: 'non_existent_plan_id', iconKey: 'shield', createdAt: todayStr, updatedAt: todayStr },
        'ج.م'
      );
      const orphanTarget = await db.goalTargets.get(`gt_vault_${orphanVaultId}`);
      if (orphanTarget) {
        throw new Error('Expected no GoalTarget created for missing planId');
      }

      // worship_prayers habit_signal must ignore missed and sunnah prayers
      const pMissed = `prayer_${todayStr}_fajr`;
      const pOnTime = `prayer_${todayStr}_dhuhr`;
      const pSunnah = `prayer_${todayStr}_dhuha`;
      await db.prayerDailyLogs.bulkPut([
        { id: pMissed, logDate: todayStr, prayerCode: 'fajr', status: 'missed', completedAt: new Date().toISOString() },
        { id: pOnTime, logDate: todayStr, prayerCode: 'dhuhr', status: 'on_time', completedAt: new Date().toISOString() },
        { id: pSunnah, logDate: todayStr, prayerCode: 'dhuha', status: 'on_time', completedAt: new Date().toISOString() },
      ]);
      try {
        const res = await resolveTargetLiveProgress(
          {
            id: 'gt_prayer_fard_only',
            planId: plan.id,
            title: 'صلوات الفرض',
            kind: 'habit_signal',
            habitSignalSource: 'worship_prayers',
            habitWindowDays: 1,
            startValue: 0,
            currentValue: 0,
            targetValue: 5,
            sortOrder: 3,
            createdAt: todayStr,
            updatedAt: todayStr,
          },
          todayStr
        );
        if (res.current !== 1) {
          throw new Error(`Expected exactly 1 fard prayer counted (ignoring missed & sunnah), got ${res.current}`);
        }
      } finally {
        await db.prayerDailyLogs.bulkDelete([pMissed, pOnTime, pSunnah]);
      }

      // computeSharedPartnerProgress must ignore linked/habit targets whose persisted currentValue is 0
      const pct = computeSharedPartnerProgress(
        [
          {
            id: 'gt_linked_zero',
            planId: plan.id,
            title: 'مسار تعلّم مرتبط',
            kind: 'linked_learning',
            linkedLearningId: 'course_x',
            startValue: 0,
            currentValue: 0,
            targetValue: 10,
            sortOrder: 1,
            createdAt: todayStr,
            updatedAt: todayStr,
          },
        ],
        [
          { id: 'ms_done', planId: plan.id, title: 'مكتمل', order: 0, isCompleted: true, createdAt: todayStr },
          { id: 'ms_open', planId: plan.id, title: 'متبقي', order: 1, isCompleted: false, createdAt: todayStr },
        ],
        []
      );
      if (pct !== 50) {
        throw new Error(`Expected shared partner progress to fall back to milestones (50%), got ${pct}%`);
      }
    } finally {
      await deletePlan(plan.id);
    }
  });

  return results;
}
