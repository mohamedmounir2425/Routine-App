import { db } from './database';
import { deletePlanFinancialMeta, savePlanFinancialMeta } from './planMetaStore';
import {
  COURSES_IN_TODAY_KEY,
  enableCourseInToday,
} from './learningQueries';
import {
  deleteLearningPacingPlan,
  saveLearningPacingPlan,
} from './learningPacingStore';
import { getLocalDateString } from '../utils/dateUtils';
import type { GoalPlan, LearningItem, LifeTask, PlanMilestone } from '../types';

export const DEMO_ID_PREFIX = 'demo_v1_';

export async function hasPlansDemoData(): Promise<boolean> {
  const [plans, courses, tasks] = await Promise.all([
    db.plans.toArray(),
    db.learningItems.toArray(),
    db.tasks.toArray(),
  ]);
  return (
    plans.some((p) => p.id.startsWith(DEMO_ID_PREFIX)) ||
    courses.some((c) => c.id.startsWith(DEMO_ID_PREFIX)) ||
    tasks.some((t) => t.id.startsWith(DEMO_ID_PREFIX))
  );
}

/**
 * Seeds a calm, realistic demo dataset tailored to the user's actual life roadmap.
 * Fully idempotent: calling it multiple times overwrites only `demo_v1_*` records.
 */
export async function seedPlansDemoData(
  todayStr: string = getLocalDateString()
): Promise<{ plans: number; milestones: number; courses: number; tasks: number }> {
  const nowIso = new Date().toISOString();

  const plans: GoalPlan[] = [
    {
      id: `${DEMO_ID_PREFIX}plan_baqarah`,
      title: 'حفظ وتدبر سورة البقرة',
      category: 'faith',
      description: 'حفظ هادئ وثابت يومياً بعد الفجر مع جلسة تسميع الخميس مع الشيخ.',
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `${DEMO_ID_PREFIX}plan_dotnet`,
      title: 'مسار .NET Full-Stack + Backend التطبيق',
      category: 'career',
      description: 'تعلم ASP.NET Core و EF Core بالتطبيق العملي على Backend تطبيق Life OS.',
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `${DEMO_ID_PREFIX}plan_bike`,
      title: 'شراء عجلة (للمسجد والحركة اليومية)',
      category: 'finance',
      description: 'هدف قريب ومحفّز يخدم العبادة والرياضة الخفيفة للظهر.',
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `${DEMO_ID_PREFIX}plan_emergency`,
      title: 'تكوين صندوق الطوارئ والأزمات',
      category: 'finance',
      description: 'مبلغ احتياطي مريح يبدأ بعد إغلاق هدف العجلة.',
      status: 'paused',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `${DEMO_ID_PREFIX}plan_cloud`,
      title: 'Cloud / DevOps وتطوير الإنجليزية',
      category: 'career',
      description: 'مؤجلة في قائمة الانتظار لحين إتقان الأساسيات في ASP.NET Core.',
      status: 'paused',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `${DEMO_ID_PREFIX}plan_longterm`,
      title: 'شراء عربية + عمرة ومساعدة الإخوة',
      category: 'personal',
      description: 'أهداف بعيدة المدى محفوظة في الرؤية دون ضغط يومي.',
      status: 'paused',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const milestones: PlanMilestone[] = [
    {
      id: `${DEMO_ID_PREFIX}ms_baq_1`,
      planId: `${DEMO_ID_PREFIX}plan_baqarah`,
      title: 'إعداد خطة الورد اليومي بعد الفجر',
      order: 1,
      isCompleted: true,
      completedAt: nowIso,
    },
    {
      id: `${DEMO_ID_PREFIX}ms_baq_2`,
      planId: `${DEMO_ID_PREFIX}plan_baqarah`,
      title: 'تجهيز تسميع الخميس القادم مع الشيخ',
      order: 2,
      isCompleted: false,
      targetDate: todayStr,
    },
    {
      id: `${DEMO_ID_PREFIX}ms_baq_3`,
      planId: `${DEMO_ID_PREFIX}plan_baqarah`,
      title: 'تثبيت الجزء الأول كاملاً (آية 1–141)',
      order: 3,
      isCompleted: false,
    },
    {
      id: `${DEMO_ID_PREFIX}ms_net_1`,
      planId: `${DEMO_ID_PREFIX}plan_dotnet`,
      title: 'مراجعة أساسيات C# و Database',
      order: 1,
      isCompleted: true,
      completedAt: nowIso,
    },
    {
      id: `${DEMO_ID_PREFIX}ms_net_2`,
      planId: `${DEMO_ID_PREFIX}plan_dotnet`,
      title: 'بناء REST APIs باستخدام ASP.NET Core و EF Core',
      order: 2,
      isCompleted: false,
    },
    {
      id: `${DEMO_ID_PREFIX}ms_net_3`,
      planId: `${DEMO_ID_PREFIX}plan_dotnet`,
      title: 'ربط Backend تطبيق Life OS بـ .NET',
      order: 3,
      isCompleted: false,
    },
  ];

  const courses: LearningItem[] = [
    {
      id: `${DEMO_ID_PREFIX}learn_baqarah`,
      spaceId: 'worship',
      goalPlanId: `${DEMO_ID_PREFIX}plan_baqarah`,
      itemType: 'course',
      title: 'تدبر سورة البقرة',
      authorOrTeacher: 'دورة إيمانية',
      totalUnits: 20,
      completedUnits: 6,
      unitLabel: 'lesson',
      status: 'active',
      targetDailyUnits: 1,
      lastStudiedAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `${DEMO_ID_PREFIX}learn_aspnet`,
      spaceId: 'work',
      goalPlanId: `${DEMO_ID_PREFIX}plan_dotnet`,
      itemType: 'course',
      title: 'ASP.NET Core Web API العملي',
      authorOrTeacher: 'مسار Backend',
      totalUnits: 16,
      completedUnits: 4,
      unitLabel: 'lecture',
      status: 'active',
      targetDailyUnits: 1,
      lastStudiedAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `${DEMO_ID_PREFIX}learn_dua`,
      spaceId: 'worship',
      goalPlanId: null,
      itemType: 'course',
      title: 'جوامع الدعاء',
      authorOrTeacher: 'علاء حامد',
      totalUnits: 15,
      completedUnits: 0,
      unitLabel: 'lesson',
      status: 'later',
      targetDailyUnits: 1,
      lastStudiedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `${DEMO_ID_PREFIX}learn_asma`,
      spaceId: 'worship',
      goalPlanId: null,
      itemType: 'course',
      title: 'تدبر أسماء الله الحسنى',
      authorOrTeacher: 'فاضل سليمان',
      totalUnits: 24,
      completedUnits: 0,
      unitLabel: 'lecture',
      status: 'later',
      targetDailyUnits: 1,
      lastStudiedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `${DEMO_ID_PREFIX}learn_zakah`,
      spaceId: 'worship',
      goalPlanId: null,
      itemType: 'course',
      title: 'باب الصدقات والزكاة',
      authorOrTeacher: 'فقه العبادات',
      totalUnits: 12,
      completedUnits: 0,
      unitLabel: 'lesson',
      status: 'later',
      targetDailyUnits: 1,
      lastStudiedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `${DEMO_ID_PREFIX}learn_muamalat`,
      spaceId: 'worship',
      goalPlanId: null,
      itemType: 'course',
      title: 'باب المعاملات',
      authorOrTeacher: 'فقه المعاملات',
      totalUnits: 14,
      completedUnits: 0,
      unitLabel: 'lesson',
      status: 'later',
      targetDailyUnits: 1,
      lastStudiedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const tasks: LifeTask[] = [
    {
      id: `${DEMO_ID_PREFIX}task_sheikh`,
      spaceId: 'worship',
      planId: `${DEMO_ID_PREFIX}plan_baqarah`,
      milestoneId: `${DEMO_ID_PREFIX}ms_baq_2`,
      sourceType: 'plan',
      title: 'مراجعة وجهين قبل تسميع الخميس مع الشيخ',
      priority: 'high',
      dueDate: todayStr,
      isCompleted: false,
      createdAt: nowIso,
    },
    {
      id: `${DEMO_ID_PREFIX}task_api`,
      spaceId: 'work',
      planId: `${DEMO_ID_PREFIX}plan_dotnet`,
      milestoneId: `${DEMO_ID_PREFIX}ms_net_2`,
      sourceType: 'plan',
      title: 'كتابة أول Controller لـ Tasks API (45 د فقط)',
      priority: 'high',
      dueDate: todayStr,
      isCompleted: false,
      createdAt: nowIso,
    },
    {
      id: `${DEMO_ID_PREFIX}task_ac`,
      spaceId: 'home',
      taskCategory: 'maintenance',
      sourceType: 'manual',
      title: 'فحص فلاتر التكييف قبل الصيف',
      priority: 'medium',
      dueDate: todayStr,
      isCompleted: false,
      createdAt: nowIso,
    },
    {
      id: `${DEMO_ID_PREFIX}task_home`,
      spaceId: 'home',
      taskCategory: 'general',
      sourceType: 'manual',
      title: 'مراجعة احتياجات البيت للأسبوع',
      priority: 'medium',
      dueDate: todayStr,
      isCompleted: false,
      createdAt: nowIso,
    },
    {
      id: `${DEMO_ID_PREFIX}task_routine`,
      spaceId: 'home',
      sourceType: 'routine',
      title: 'تهوية الشقة صباحاً',
      priority: 'low',
      isRecurring: true,
      recurrenceRule: 'daily',
      recurringCompletionDates: [],
      isCompleted: false,
      createdAt: nowIso,
    },
    {
      id: `${DEMO_ID_PREFIX}task_back`,
      spaceId: 'health',
      sourceType: 'manual',
      title: 'جلسة تمارين الظهر (20 دقيقة بعد العشاء)',
      priority: 'high',
      dueDate: todayStr,
      isCompleted: false,
      createdAt: nowIso,
    },
    {
      id: `${DEMO_ID_PREFIX}task_ai`,
      spaceId: 'plans',
      sourceType: 'manual',
      title: '20 دقيقة متابعة LinkedIn وسوق الـ AI يوم السبت',
      priority: 'low',
      dueDate: todayStr,
      isCompleted: false,
      createdAt: nowIso,
    },
  ];

  await db.transaction(
    'rw',
    [db.plans, db.planMilestones, db.learningItems, db.tasks],
    async () => {
      await db.plans.bulkPut(plans);
      await db.planMilestones.bulkPut(milestones);
      await db.learningItems.bulkPut(courses);
      await db.tasks.bulkPut(tasks);
    }
  );

  savePlanFinancialMeta(`${DEMO_ID_PREFIX}plan_bike`, {
    targetAmount: 5000,
    currentAmount: 1500,
    currency: 'ج.م',
  });
  savePlanFinancialMeta(`${DEMO_ID_PREFIX}plan_emergency`, {
    targetAmount: 30000,
    currentAmount: 4000,
    currency: 'ج.م',
  });

  saveLearningPacingPlan({
    itemId: `${DEMO_ID_PREFIX}learn_baqarah`,
    preset: '1m',
    durationDays: 28,
    startDate: todayStr,
    baselineUnits: 6,
  });
  saveLearningPacingPlan({
    itemId: `${DEMO_ID_PREFIX}learn_aspnet`,
    preset: '1m',
    durationDays: 28,
    startDate: todayStr,
    baselineUnits: 4,
  });

  enableCourseInToday(`${DEMO_ID_PREFIX}learn_baqarah`);

  return {
    plans: plans.length,
    milestones: milestones.length,
    courses: courses.length,
    tasks: tasks.length,
  };
}

/**
 * Removes ONLY `demo_v1_*` records so real user data is never touched.
 */
export async function clearPlansDemoData(): Promise<void> {
  const [plans, milestones, courses, logs, tasks] = await Promise.all([
    db.plans.toArray(),
    db.planMilestones.toArray(),
    db.learningItems.toArray(),
    db.learningLogs.toArray(),
    db.tasks.toArray(),
  ]);

  const demoPlanIds = plans.filter((p) => p.id.startsWith(DEMO_ID_PREFIX)).map((p) => p.id);
  const demoMsIds = milestones.filter((m) => m.id.startsWith(DEMO_ID_PREFIX)).map((m) => m.id);
  const demoCourseIds = courses.filter((c) => c.id.startsWith(DEMO_ID_PREFIX)).map((c) => c.id);
  const demoCourseIdSet = new Set(demoCourseIds);
  const demoLogIds = logs
    .filter((l) => l.id.startsWith(DEMO_ID_PREFIX) || demoCourseIdSet.has(l.learningItemId))
    .map((l) => l.id);
  const demoTaskIds = tasks.filter((t) => t.id.startsWith(DEMO_ID_PREFIX)).map((t) => t.id);

  await db.transaction(
    'rw',
    [db.plans, db.planMilestones, db.learningItems, db.learningLogs, db.tasks],
    async () => {
      if (demoPlanIds.length > 0) await db.plans.bulkDelete(demoPlanIds);
      if (demoMsIds.length > 0) await db.planMilestones.bulkDelete(demoMsIds);
      if (demoCourseIds.length > 0) await db.learningItems.bulkDelete(demoCourseIds);
      if (demoLogIds.length > 0) await db.learningLogs.bulkDelete(demoLogIds);
      if (demoTaskIds.length > 0) await db.tasks.bulkDelete(demoTaskIds);
    }
  );

  for (const id of demoPlanIds) {
    deletePlanFinancialMeta(id);
  }
  for (const id of demoCourseIds) {
    deleteLearningPacingPlan(id);
  }

  try {
    const raw = localStorage.getItem(COURSES_IN_TODAY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const filtered = parsed.filter((id) => typeof id === 'string' && !demoCourseIdSet.has(id));
        localStorage.setItem(COURSES_IN_TODAY_KEY, JSON.stringify(filtered));
      }
    }
  } catch {
    // ignore
  }
}
