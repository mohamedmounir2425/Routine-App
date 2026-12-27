import type { GoalPlan, LearningItem, LearningLog, LifeTask, PlanMilestone } from '../../types';
import { RoutineDatabase } from '../../db/database';
import { getPlanDetailViewMode, setPlanDetailViewMode } from '../../db/planMetaStore';
import { createShareInvite } from '../../db/sharing/shareRepository';
import { classifyCollabEventTier } from '../../db/sharing/collabNotificationService';
import { addDaysToLocalDate } from '../../utils/dateUtils';
import {
  buildHeroMiniStepper,
  compute30DayHeatmap,
  computeHeatmapWindow,
  computeMomentumRings,
  computePredictiveEta,
  computeRewardPoints,
  getCompanionSpeech,
  pickSmartContextHero,
} from './planCockpitEngine';

interface TestResult {
  name: string;
  passed: boolean;
}

export async function runPlanCockpitEngineTests(): Promise<TestResult[]> {
  const results: TestResult[] = [];
  const check = async (name: string, fn: () => void | Promise<void>) => {
    try {
      await fn();
      results.push({ name, passed: true });
    } catch (error) {
      console.error(`FAIL ${name}:`, error);
      results.push({ name, passed: false });
    }
  };

  const faithPlan: GoalPlan = {
    id: 'p_faith',
    title: 'حفظ سورة البقرة',
    category: 'faith',
    description: 'ثبات بعد الفجر',
    status: 'active',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
  };

  const careerPlan: GoalPlan = {
    id: 'p_career',
    title: 'مسار .NET',
    category: 'career',
    description: 'لأنك تبني طريقك لوظيفة أفضل',
    status: 'active',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-12T00:00:00.000Z',
  };

  const sampleCourse: LearningItem = {
    id: 'c_1',
    spaceId: 'work',
    goalPlanId: 'p_career',
    itemType: 'course',
    title: 'ASP.NET Core API',
    totalUnits: 12,
    completedUnits: 4,
    unitLabel: 'lecture',
    status: 'active',
    targetDailyUnits: 1,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-12T00:00:00.000Z',
  };

  const faithMs: PlanMilestone = {
    id: 'ms_faith_1',
    planId: 'p_faith',
    title: 'تسميع الوجه الأول',
    order: 1,
    isCompleted: false,
  };

  const careerMs: PlanMilestone = {
    id: 'ms_career_1',
    planId: 'p_career',
    title: 'كتابة Tasks API Controller',
    order: 1,
    isCompleted: false,
  };

  await check('pickSmartContextHero selects faith at dawn, course in afternoon, career at evening, and scales low energy', () => {
    const entries = [
      { plan: faithPlan, progress: 20, nextStep: { kind: 'milestone' as const, milestone: faithMs } },
      { plan: careerPlan, progress: 30, nextStep: { kind: 'milestone' as const, milestone: careerMs } },
    ];

    const dawn = pickSmartContextHero({
      now: new Date(2026, 11, 20, 5, 30),
      enrichedPlans: entries,
      activeCourses: [sampleCourse],
      lowEnergyMode: false,
    });
    if (!dawn || dawn.plan?.id !== 'p_faith' || dawn.primaryMinutes !== 45 || dawn.warmupMinutes !== 10) {
      throw new Error(`Unexpected dawn recommendation: ${JSON.stringify(dawn)}`);
    }

    const afternoon = pickSmartContextHero({
      now: new Date(2026, 11, 20, 17, 15),
      enrichedPlans: entries,
      activeCourses: [sampleCourse],
      lowEnergyMode: false,
    });
    if (!afternoon || afternoon.course?.id !== 'c_1') {
      throw new Error(`Unexpected afternoon recommendation: ${JSON.stringify(afternoon)}`);
    }

    const eveningLow = pickSmartContextHero({
      now: new Date(2026, 11, 20, 20, 0),
      enrichedPlans: entries,
      activeCourses: [sampleCourse],
      lowEnergyMode: true,
    });
    if (!eveningLow || eveningLow.plan?.id !== 'p_career' || eveningLow.primaryMinutes !== 15 || eveningLow.warmupMinutes !== 5) {
      throw new Error(`Unexpected evening low-energy recommendation: ${JSON.stringify(eveningLow)}`);
    }
  });

  await check('computeMomentumRings scales targets guilt-free in low-energy mode and clamps 0..100', () => {
    const todayStr = '2026-12-27';
    const plansById = new Map<string, GoalPlan>([
      [faithPlan.id, faithPlan],
      [careerPlan.id, careerPlan],
    ]);

    const normal = computeMomentumRings({
      todayStr,
      lowEnergyMode: false,
      prayerLogsToday: [{ logDate: todayStr }, { logDate: todayStr }, { logDate: todayStr }],
      azkarLogsToday: [],
      wirdLogsToday: [],
      quranLogsToday: [],
      milestones: [],
      tasks: [],
      learningLogsToday: [
        {
          id: 'l1',
          learningItemId: 'c_1',
          unitsCompleted: 1,
          logDate: todayStr,
          loggedAt: `${todayStr}T12:00:00Z`,
        },
      ],
      workoutLogsToday: [{ completedAt: `${todayStr}T09:00:00Z` }],
      healthRecordsToday: [],
      proofLogsToday: [],
      plansById,
    });

    const low = computeMomentumRings({
      todayStr,
      lowEnergyMode: true,
      prayerLogsToday: [{ logDate: todayStr }, { logDate: todayStr }, { logDate: todayStr }],
      azkarLogsToday: [],
      wirdLogsToday: [],
      quranLogsToday: [],
      milestones: [],
      tasks: [],
      learningLogsToday: [
        {
          id: 'l1',
          learningItemId: 'c_1',
          unitsCompleted: 1,
          logDate: todayStr,
          loggedAt: `${todayStr}T12:00:00Z`,
        },
      ],
      workoutLogsToday: [{ completedAt: `${todayStr}T09:00:00Z` }],
      healthRecordsToday: [],
      proofLogsToday: [],
      plansById,
    });

    if (normal.faithPct !== 50 || low.faithPct !== 100) {
      throw new Error(`Expected faithPct 50/100, got ${normal.faithPct}/${low.faithPct}`);
    }
    if (normal.careerPct !== 33 || low.careerPct !== 100) {
      throw new Error(`Expected careerPct 33/100, got ${normal.careerPct}/${low.careerPct}`);
    }
    if (normal.healthPct !== 100 || low.healthPct !== 100) {
      throw new Error(`Expected healthPct 100/100, got ${normal.healthPct}/${low.healthPct}`);
    }
  });

  await check('compute30DayHeatmap returns 30 ordered days, maps 0/1/2 levels, and keeps streak when today is still 0', () => {
    const todayStr = '2026-12-27';
    const d1 = addDaysToLocalDate(todayStr, -1);
    const d2 = addDaysToLocalDate(todayStr, -2);
    const d3 = addDaysToLocalDate(todayStr, -3);

    const hm = compute30DayHeatmap({
      todayStr,
      milestones: [],
      tasks: [],
      learningLogs: [],
      proofLogs: [],
      prayerLogs: [
        { logDate: d1 },
        { logDate: d1 },
        { logDate: d1 },
        { logDate: d2 },
        { logDate: d3 },
      ],
      azkarLogs: [],
      wirdLogs: [],
      quranLogs: [],
      workoutLogs: [],
    });

    if (hm.days.length !== 30) throw new Error(`Expected 30 days, got ${hm.days.length}`);
    if (hm.days[29].date !== todayStr || hm.days[29].level !== 0) {
      throw new Error(`Expected today level 0, got ${JSON.stringify(hm.days[29])}`);
    }
    if (hm.days[28].level !== 2 || hm.days[27].level !== 1) {
      throw new Error(`Expected levels 2 and 1, got ${hm.days[28].level} and ${hm.days[27].level}`);
    }
    if (hm.streakDays !== 3 || hm.activeDaysCount !== 3) {
      throw new Error(`Expected streak 3 & active 3, got ${hm.streakDays} & ${hm.activeDaysCount}`);
    }
  });

  await check('computePredictiveEta formats velocity estimate and handles 100% completion', () => {
    const todayStr = '2026-12-27';
    const done = computePredictiveEta({
      plan: careerPlan,
      progress: 100,
      milestones: [],
      tasks: [],
      linkedLearning: [],
      learningLogs: [],
      lowEnergyMode: false,
      todayStr,
    });
    if (!done.includes('اكتملت')) throw new Error(`Unexpected completed ETA: ${done}`);

    const milestones: PlanMilestone[] = [
      { id: 'm1', planId: careerPlan.id, title: '1', order: 1, isCompleted: true, completedAt: '2026-12-10T10:00:00Z' },
      { id: 'm2', planId: careerPlan.id, title: '2', order: 2, isCompleted: true, completedAt: '2026-12-20T10:00:00Z' },
      { id: 'm3', planId: careerPlan.id, title: '3', order: 3, isCompleted: false },
      { id: 'm4', planId: careerPlan.id, title: '4', order: 4, isCompleted: false },
    ];
    const eta = computePredictiveEta({
      plan: careerPlan,
      progress: 50,
      milestones,
      tasks: [],
      linkedLearning: [],
      learningLogs: [],
      lowEnergyMode: false,
      todayStr,
    });
    if (!eta.startsWith('بمعدلك الحالي:')) {
      throw new Error(`Unexpected velocity ETA: ${eta}`);
    }
  });

  await check('computeRewardPoints sums all deterministic sources and deducts claimedPoints', () => {
    const milestones: PlanMilestone[] = [
      { id: 'm1', planId: 'p1', title: '1', order: 1, isCompleted: true },
      { id: 'm2', planId: 'p1', title: '2', order: 2, isCompleted: false },
    ];
    const tasks: LifeTask[] = [
      {
        id: 't1',
        spaceId: 'work',
        planId: 'p1',
        title: 'API',
        priority: 'high',
        isCompleted: true,
        actualMinutes: 25,
        createdAt: '2026-12-01T00:00:00Z',
      },
    ];
    const learningLogs: LearningLog[] = [
      { id: 'l1', learningItemId: 'c1', unitsCompleted: 2, logDate: '2026-12-27', loggedAt: '2026-12-27T10:00:00Z' },
    ];
    const pts = computeRewardPoints({
      milestones,
      tasks,
      learningLogs,
      claimedPoints: 50,
      proofLogs: [
        {
          id: 'pr1',
          planId: 'p1',
          stepTitle: 'API',
          note: 'done',
          pointsAwarded: 20,
          logDate: '2026-12-27',
          createdAt: '2026-12-27T12:00:00Z',
        },
      ],
    });
    // earned = 40 + 15 + 20 + 25 + 20 = 120, total = 120 - 50 = 70
    if (pts.earnedTotal !== 120 || pts.total !== 70 || pts.claimedPoints !== 50) {
      throw new Error(`Expected 120 earned / 70 available, got ${JSON.stringify(pts)}`);
    }
  });

  await check('computeHeatmapWindow returns 196 ordered days for the full-width strip', () => {
    const todayStr = '2026-12-27';
    const hm = computeHeatmapWindow(
      {
        todayStr,
        milestones: [],
        tasks: [],
        learningLogs: [],
        proofLogs: [],
        prayerLogs: [{ logDate: todayStr }],
        azkarLogs: [],
        wirdLogs: [],
        quranLogs: [],
        workoutLogs: [],
      },
      196
    );
    if (hm.days.length !== 196) throw new Error(`Expected 196 days, got ${hm.days.length}`);
    if (hm.days[195].date !== todayStr || hm.days[195].level !== 1) {
      throw new Error(`Unexpected latest day: ${JSON.stringify(hm.days[195])}`);
    }
  });

  await check('buildHeroMiniStepper returns completed, active, and locked contextual nodes', () => {
    const ms1: PlanMilestone = { id: 'm1', planId: careerPlan.id, title: 'أول', order: 1, isCompleted: true };
    const ms2: PlanMilestone = { id: 'm2', planId: careerPlan.id, title: 'ثاني', order: 2, isCompleted: false };
    const ms3: PlanMilestone = { id: 'm3', planId: careerPlan.id, title: 'ثالث', order: 3, isCompleted: false };
    const rec = pickSmartContextHero({
      now: new Date(2026, 11, 20, 20, 0),
      enrichedPlans: [{ plan: careerPlan, progress: 33, nextStep: { kind: 'milestone', milestone: ms2 } }],
      activeCourses: [],
      lowEnergyMode: false,
    });
    const stepper = buildHeroMiniStepper({
      recommendation: rec,
      milestones: [ms1, ms2, ms3],
      tasks: [],
    });
    if (
      stepper.length !== 3 ||
      stepper[0].state !== 'completed' ||
      stepper[1].state !== 'active' ||
      stepper[2].state !== 'locked'
    ) {
      throw new Error(`Unexpected stepper: ${JSON.stringify(stepper)}`);
    }
  });

  await check('getCompanionSpeech adapts warmly to idle, low-energy, and celebrate states', () => {
    const idle = getCompanionSpeech({ hour: 15, todayActivityCount: 0, streakDays: 0, lowEnergyMode: false, hasPlans: true });
    const low = getCompanionSpeech({ hour: 15, todayActivityCount: 0, streakDays: 2, lowEnergyMode: true, hasPlans: true });
    const hype = getCompanionSpeech({ hour: 19, todayActivityCount: 4, streakDays: 5, lowEnergyMode: false, hasPlans: true });
    if (idle.mood !== 'idle' || low.mood !== 'cozy' || hype.mood !== 'celebrate') {
      throw new Error(`Unexpected companion moods: ${idle.mood}, ${low.mood}, ${hype.mood}`);
    }
  });

  await check('getPlanDetailViewMode and setPlanDetailViewMode persist selected detail view', () => {
    setPlanDetailViewMode('list');
    if (getPlanDetailViewMode() !== 'list') {
      throw new Error(`Expected 'list', got ${getPlanDetailViewMode()}`);
    }
    setPlanDetailViewMode('board');
    if (getPlanDetailViewMode() !== 'board') {
      throw new Error(`Expected 'board', got ${getPlanDetailViewMode()}`);
    }
    setPlanDetailViewMode('roadmap');
    if (getPlanDetailViewMode() !== 'roadmap') {
      throw new Error(`Expected 'roadmap', got ${getPlanDetailViewMode()}`);
    }
  });

  await check('createShareInvite allows same email across distinct goalPlanIds and blocks duplicate on same goalPlanId', async () => {
    const testDb = new RoutineDatabase(`test_plan_share_${Date.now()}`);
    await testDb.open();
    try {
      await createShareInvite(
        {
          invitedByUserId: 'owner_1',
          invitedEmail: 'partner@example.com',
          userSpaceId: null,
          goalPlanId: 'plan_a',
          sectionScope: 'all',
          permission: 'view',
        },
        testDb,
        'guest'
      );
      await createShareInvite(
        {
          invitedByUserId: 'owner_1',
          invitedEmail: 'partner@example.com',
          userSpaceId: null,
          goalPlanId: 'plan_b',
          sectionScope: 'all',
          permission: 'edit',
        },
        testDb,
        'guest'
      );

      let blocked = false;
      try {
        await createShareInvite(
          {
            invitedByUserId: 'owner_1',
            invitedEmail: 'partner@example.com',
            userSpaceId: null,
            goalPlanId: 'plan_a',
            sectionScope: 'all',
            permission: 'edit',
          },
          testDb,
          'guest'
        );
      } catch {
        blocked = true;
      }
      if (!blocked) {
        throw new Error('Expected duplicate invite on same goalPlanId to be rejected');
      }
    } finally {
      await testDb.delete();
    }
  });

  await check('classifyCollabEventTier classifies plan sharing and encouragement events accurately', () => {
    if (classifyCollabEventTier({ kind: 'plan_share_invited', detail: '' }) !== 'urgent') {
      throw new Error('Expected plan_share_invited to be urgent');
    }
    if (classifyCollabEventTier({ kind: 'plan_milestone_completed', detail: '' }) !== 'milestone') {
      throw new Error('Expected plan_milestone_completed to be milestone');
    }
    if (classifyCollabEventTier({ kind: 'plan_encouragement', detail: '' }) !== 'milestone') {
      throw new Error('Expected plan_encouragement to be milestone');
    }
  });

  return results;
}
