import { db } from './database';
import { calculatePlanProgress, createPlan, deletePlan, getPlanNextStep } from './goalPlanQueries';
import {
  createLearningItem,
  deleteLearningItem,
  getLearningItemsBySpace,
  logLearningProgress,
  setLearningItemStatus,
} from './learningQueries';
import {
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

  return results;
}
