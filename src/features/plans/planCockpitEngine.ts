import type {
  GoalPlan,
  LearningItem,
  LearningLog,
  LifeTask,
  PlanCategory,
  PlanMilestone,
} from '../../types';
import type { PlanNextStep } from '../../db/goalPlanQueries';
import type { PlanProofLog } from '../../db/planMetaStore';
import { addDaysToLocalDate, parseLocalDate } from '../../utils/dateUtils';

export const CATEGORY_LABELS_AR: Record<PlanCategory, string> = {
  faith: 'إيماني',
  career: 'مهني',
  health: 'صحي',
  finance: 'مالي',
  personal: 'شخصي',
};

const CATEGORY_WHY_FALLBACK: Record<PlanCategory | 'learning', string> = {
  faith: 'ثبات هادئ يومياً يورث السكينة والبركة في وقتك',
  career: 'لأنك تبني طريقك لمسار مهني أقوى واستقرار أفضل',
  health: 'حركة بسيطة ثابتة تحمي طاقتك وصحتك على المدى الطويل',
  finance: 'إيداعات صغيرة منتظمة تقرّبك من هدفك المالي بثبات',
  personal: 'خطوة صغيرة ثابتة كل يوم تصنع فارقاً تراكمياً حقيقياً',
  learning: 'استمرارية هادئة في التعلم تبني خبرة حقيقية تدوم',
};

export interface EnrichedPlanEntry {
  plan: GoalPlan;
  progress: number;
  nextStep: PlanNextStep;
  etaLabel: string;
  partnerInitials: string[];
  remainingStepsCount: number;
}

export interface SmartHeroRecommendation {
  contextLabel: string;
  category: PlanCategory | 'learning';
  categoryLabel: string;
  stepTitle: string;
  whyAnchor: string;
  primaryMinutes: number;
  warmupMinutes: number;
  plan?: GoalPlan;
  nextStep?: PlanNextStep;
  course?: LearningItem;
}

export interface MomentumRingsSummary {
  faithPct: number;
  careerPct: number;
  healthPct: number;
}

export interface HeatmapDayActivity {
  date: string;
  count: number;
  level: 0 | 1 | 2;
}

export interface MomentumHeatmapSummary {
  days: HeatmapDayActivity[];
  streakDays: number;
  activeDaysCount: number;
}

export interface RewardPointsBreakdown {
  earnedTotal: number;
  claimedPoints: number;
  total: number;
  fromMilestones: number;
  fromTasks: number;
  fromLearning: number;
  fromFocusMinutes: number;
  fromProofLogs: number;
}

export interface MiniStepperNode {
  id: string;
  title: string;
  state: 'completed' | 'active' | 'locked';
}

export type CompanionMood = 'idle' | 'focused' | 'celebrate' | 'cozy';

export interface PrayerSignal {
  logDate: string;
}

export interface AzkarSignal {
  date: string;
  isFullyCompleted?: boolean;
}

export interface WirdSignal {
  logDate: string;
}

export interface QuranSignal {
  logDate: string;
}

export interface WorkoutSignal {
  completedAt: string;
}

export interface HealthRecordSignal {
  kind: string;
  data: {
    date?: string;
    status?: string;
  };
}

function clampPct(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)));
}

function getStepTitleFromPlan(
  plan: GoalPlan,
  nextStep: PlanNextStep
): string {
  if (!nextStep) return plan.title;
  if (nextStep.kind === 'milestone') return nextStep.milestone.title;
  if (nextStep.kind === 'task') return nextStep.task.title;
  if (nextStep.kind === 'learning') {
    return `${nextStep.item.title} (${nextStep.item.completedUnits + 1}/${nextStep.item.totalUnits})`;
  }
  return `دعم هدف ${plan.title}`;
}

function formatWeeksAr(weeks: number): string {
  if (weeks <= 1) return 'خلال أسبوع';
  if (weeks === 2) return 'خلال أسبوعين';
  if (weeks <= 10) return `خلال ${weeks} أسابيع`;
  const months = Math.max(3, Math.round(weeks / 4.3));
  if (months <= 10) return `خلال ${months} أشهر`;
  return `خلال ${months} شهراً`;
}

export function pickSmartContextHero(input: {
  now?: Date;
  enrichedPlans: Array<{ plan: GoalPlan; progress: number; nextStep: PlanNextStep }>;
  activeCourses: LearningItem[];
  lowEnergyMode: boolean;
}): SmartHeroRecommendation | null {
  const { enrichedPlans, activeCourses, lowEnergyMode } = input;
  if (enrichedPlans.length === 0 && activeCourses.length === 0) return null;

  const now = input.now ?? new Date();
  const totalMinutes = now.getHours() * 60 + now.getMinutes();
  const primaryMinutes = lowEnergyMode ? 15 : 45;
  const warmupMinutes = lowEnergyMode ? 5 : 10;

  const buildFromPlan = (
    entry: { plan: GoalPlan; progress: number; nextStep: PlanNextStep },
    contextLabel: string
  ): SmartHeroRecommendation => ({
    contextLabel,
    category: entry.plan.category,
    categoryLabel: CATEGORY_LABELS_AR[entry.plan.category] ?? 'خطة',
    stepTitle: getStepTitleFromPlan(entry.plan, entry.nextStep),
    whyAnchor:
      entry.plan.description?.trim() || CATEGORY_WHY_FALLBACK[entry.plan.category],
    primaryMinutes,
    warmupMinutes,
    plan: entry.plan,
    nextStep: entry.nextStep,
  });

  const buildFromCourse = (
    course: LearningItem,
    contextLabel: string
  ): SmartHeroRecommendation => ({
    contextLabel,
    category: course.spaceId === 'worship' ? 'faith' : 'learning',
    categoryLabel: course.spaceId === 'worship' ? 'إيماني' : 'تعلم',
    stepTitle: `${course.title} (${course.completedUnits + 1}/${course.totalUnits})`,
    whyAnchor: CATEGORY_WHY_FALLBACK.learning,
    primaryMinutes,
    warmupMinutes,
    course,
  });

  // 04:00 - 07:30: Dawn / Faith & Quran window
  if (totalMinutes >= 240 && totalMinutes <= 450) {
    const faithPlan = enrichedPlans.find(
      (e) => e.plan.category === 'faith' && e.nextStep !== null
    );
    if (faithPlan) return buildFromPlan(faithPlan, 'أصفى وقت في يومك — خطوة الفجر');

    const worshipCourse = activeCourses.find((c) => c.spaceId === 'worship');
    if (worshipCourse) return buildFromCourse(worshipCourse, 'أصفى وقت في يومك — خطوة الفجر');
  }

  // 16:30 - 19:00: Quiet afternoon window / Active Learning
  if (totalMinutes >= 990 && totalMinutes < 1140) {
    const firstCourse = activeCourses[0];
    if (firstCourse) return buildFromCourse(firstCourse, 'وقت هادئ بين المغرب والعشاء');

    const learningPlan = enrichedPlans.find((e) => e.nextStep?.kind === 'learning');
    if (learningPlan) return buildFromPlan(learningPlan, 'وقت هادئ بين المغرب والعشاء');
  }

  // 19:00 - 22:00: Evening focused session / Career
  if (totalMinutes >= 1140 && totalMinutes < 1320) {
    const careerPlan = enrichedPlans.find(
      (e) => e.plan.category === 'career' && e.nextStep !== null
    );
    if (careerPlan) return buildFromPlan(careerPlan, 'جلسة مركزة قصيرة قبل إغلاق اليوم');
  }

  // Fallback: highest-priority non-financial active plan, then course, then financial, then first plan
  const nonFinancial = enrichedPlans.find(
    (e) => e.nextStep !== null && e.nextStep.kind !== 'financial'
  );
  if (nonFinancial) return buildFromPlan(nonFinancial, 'خطوة مركزة مقترحة الآن');

  if (activeCourses.length > 0) {
    return buildFromCourse(activeCourses[0], 'خطوة مركزة مقترحة الآن');
  }

  const financial = enrichedPlans.find((e) => e.nextStep?.kind === 'financial');
  if (financial) return buildFromPlan(financial, 'خطوة مركزة مقترحة الآن');

  return buildFromPlan(enrichedPlans[0], 'خطوة مركزة مقترحة الآن');
}

export function buildHeroMiniStepper(input: {
  recommendation: SmartHeroRecommendation | null;
  milestones: PlanMilestone[];
  tasks: LifeTask[];
}): MiniStepperNode[] {
  const { recommendation, milestones, tasks } = input;
  if (!recommendation) return [];

  if (recommendation.plan) {
    const planId = recommendation.plan.id;
    const planMs = [...milestones]
      .filter((m) => m.planId === planId)
      .sort((a, b) => a.order - b.order);

    if (planMs.length > 0) {
      const firstOpenIdx = planMs.findIndex((m) => !m.isCompleted);
      const startIdx =
        firstOpenIdx === -1
          ? Math.max(0, planMs.length - 3)
          : Math.max(0, firstOpenIdx - 1);
      const slice = planMs.slice(startIdx, startIdx + 3);
      return slice.map((m, i) => {
        const absoluteIdx = startIdx + i;
        const state: MiniStepperNode['state'] = m.isCompleted
          ? 'completed'
          : absoluteIdx === firstOpenIdx
            ? 'active'
            : 'locked';
        return { id: m.id, title: m.title, state };
      });
    }

    const planTasks = tasks
      .filter((t) => t.planId === planId && !t.isRecurring)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    if (planTasks.length > 0) {
      const firstOpenIdx = planTasks.findIndex((t) => !t.isCompleted);
      const startIdx =
        firstOpenIdx === -1
          ? Math.max(0, planTasks.length - 3)
          : Math.max(0, firstOpenIdx - 1);
      return planTasks.slice(startIdx, startIdx + 3).map((t, i) => {
        const absoluteIdx = startIdx + i;
        const state: MiniStepperNode['state'] = t.isCompleted
          ? 'completed'
          : absoluteIdx === firstOpenIdx
            ? 'active'
            : 'locked';
        return { id: t.id, title: t.title, state };
      });
    }

    return [];
  }

  if (recommendation.course) {
    const course = recommendation.course;
    const curr = course.completedUnits + 1;
    const total = Math.max(1, course.totalUnits);
    const nodes: MiniStepperNode[] = [];
    if (course.completedUnits > 0) {
      nodes.push({
        id: `${course.id}_prev`,
        title: `الوحدة #${course.completedUnits}`,
        state: 'completed',
      });
    }
    if (curr <= total) {
      nodes.push({
        id: `${course.id}_curr`,
        title: `الوحدة #${curr}`,
        state: 'active',
      });
    }
    if (curr + 1 <= total) {
      nodes.push({
        id: `${course.id}_next`,
        title: `الوحدة #${curr + 1}`,
        state: 'locked',
      });
    }
    return nodes.slice(0, 3);
  }

  return [];
}

export function getCompanionSpeech(input: {
  hour: number;
  todayActivityCount: number;
  streakDays: number;
  lowEnergyMode: boolean;
  hasPlans: boolean;
}): { message: string; mood: CompanionMood } {
  const { hour, todayActivityCount, streakDays, lowEnergyMode, hasPlans } = input;

  if (!hasPlans) {
    return {
      message: 'أهلاً بك! خلينا نبدأ بخطة واحدة خفيفة تهمك الشهر ده.',
      mood: 'cozy',
    };
  }

  if (lowEnergyMode) {
    return {
      message: 'مفيش ضغط النهاردة — خطوة صغيرة واحدة كفاية تحافظ على إيقاعك.',
      mood: 'cozy',
    };
  }

  if (todayActivityCount >= 3) {
    return {
      message:
        streakDays >= 3
          ? `عاش! شعلتك شغالة لـ ${streakDays} أيام متواصلة — نكمّل بخطوة هادية؟`
          : 'عاش! شعلتك شغالة النهاردة، تحب نكمّل المحطة اللي جاية؟',
      mood: 'celebrate',
    };
  }

  if (todayActivityCount > 0) {
    return {
      message: 'بداية جميلة النهاردة! خطوة كمان بسيطة تقربك من هدفك.',
      mood: 'focused',
    };
  }

  if (hour >= 4 && hour < 12) {
    return {
      message: 'صباح الخير — 10 دقايق تسخين دلوقتي هتظبط مود اليوم كله.',
      mood: 'cozy',
    };
  }

  if (hour >= 21 || hour < 4) {
    return {
      message: 'الوقت هادي — نراجع خطوة خفيفة أو نقفل اليوم بسلام؟',
      mood: 'cozy',
    };
  }

  return {
    message: 'لسه ما بدأناش النهاردة — 10 دقايق تسخين ونكسر الكسل؟',
    mood: 'idle',
  };
}

export function computePredictiveEta(input: {
  plan: GoalPlan;
  progress: number;
  milestones: PlanMilestone[];
  tasks: LifeTask[];
  linkedLearning: LearningItem[];
  learningLogs: LearningLog[];
  lowEnergyMode: boolean;
  todayStr: string;
}): string {
  const {
    plan,
    progress,
    milestones,
    tasks,
    linkedLearning,
    learningLogs,
    lowEnergyMode,
    todayStr,
  } = input;

  if (progress >= 100) return 'اكتملت الخطة بحمد الله';

  const activeLearning = linkedLearning.filter((item) => item.status !== 'archived');
  const linkedCourseIds = new Set(activeLearning.map((item) => item.id));

  const remainingMilestones = milestones.filter((m) => !m.isCompleted).length;
  const remainingTasks = tasks.filter(
    (t) => !t.isCompleted && !t.isRecurring && !t.milestoneId
  ).length;
  const remainingLearningUnits = activeLearning.reduce(
    (sum, item) => sum + Math.max(0, item.totalUnits - item.completedUnits),
    0
  );
  const remaining = remainingMilestones + remainingTasks + remainingLearningUnits;

  const cutoffDate28d = addDaysToLocalDate(todayStr, -27);
  const recentMilestones = milestones.filter(
    (m) => m.isCompleted && m.completedAt && m.completedAt.slice(0, 10) >= cutoffDate28d
  ).length;
  const recentTasks = tasks.filter(
    (t) =>
      t.isCompleted &&
      !t.milestoneId &&
      t.completedAt &&
      t.completedAt.slice(0, 10) >= cutoffDate28d
  ).length;
  const recentLearningUnits = learningLogs
    .filter((log) => linkedCourseIds.has(log.learningItemId) && log.logDate >= cutoffDate28d)
    .reduce((sum, log) => sum + (log.unitsCompleted || 0), 0);

  const recentCompletions = recentMilestones + recentTasks + recentLearningUnits;

  const todayMs = parseLocalDate(todayStr).getTime();
  const createdMs = plan.createdAt ? parseLocalDate(plan.createdAt).getTime() : todayMs;
  const daysSinceCreated = Math.max(1, (todayMs - createdMs) / 86_400_000);
  const activeWeeks = Math.min(4, Math.max(1, daysSinceCreated / 7));

  if (recentCompletions > 0 && remaining > 0) {
    const weeklyRate = recentCompletions / activeWeeks;
    const rawWeeks = Math.max(
      1,
      Math.ceil((remaining / weeklyRate) * (lowEnergyMode ? 1.25 : 1))
    );
    return `بمعدلك الحالي: متوقع الانتهاء ${formatWeeksAr(rawWeeks)}`;
  }

  if (plan.targetDate) {
    const targetMs = parseLocalDate(plan.targetDate).getTime();
    const diffDays = Math.round((targetMs - todayMs) / 86_400_000);
    if (diffDays < 0) return 'تجاوز الموعد المستهدف — يمكنك تحديثه بهدوء';
    if (diffDays === 0) return 'الموعد المستهدف هو اليوم';
    const weeksLeft = Math.max(1, Math.ceil(diffDays / 7));
    return `الموعد المستهدف ${formatWeeksAr(weeksLeft)}`;
  }

  if (remaining > 0) {
    const calmCoursePace = activeLearning.reduce(
      (sum, item) => sum + Math.max(1, item.targetDailyUnits || 1) * (lowEnergyMode ? 3 : 5),
      0
    );
    const calmStepPace = remainingMilestones + remainingTasks > 0 ? (lowEnergyMode ? 1 : 2) : 0;
    const weeklyCalmPace = Math.max(1, calmCoursePace + calmStepPace);
    const weeks = Math.max(1, Math.ceil(remaining / weeklyCalmPace));
    return `بمعدل هادئ: متوقع الانتهاء ${formatWeeksAr(weeks)}`;
  }

  return 'أضف خطوتك الأولى لبدء حساب التوقيت المتوقع';
}

function getTaskFocusMinutes(task: LifeTask): number {
  if (Array.isArray(task.focusSessions) && task.focusSessions.length > 0) {
    return task.focusSessions.reduce(
      (sum, s) => sum + (typeof s.durationMinutes === 'number' ? s.durationMinutes : 0),
      0
    );
  }
  return typeof task.actualMinutes === 'number' ? task.actualMinutes : 0;
}

function getTaskFocusMinutesOnDate(task: LifeTask, dateStr: string): number {
  if (!Array.isArray(task.focusSessions) || task.focusSessions.length === 0) return 0;
  return task.focusSessions
    .filter((s) => s.startedAt?.slice(0, 10) === dateStr || s.endedAt?.slice(0, 10) === dateStr)
    .reduce((sum, s) => sum + (typeof s.durationMinutes === 'number' ? s.durationMinutes : 0), 0);
}

export function computeMomentumRings(input: {
  todayStr: string;
  lowEnergyMode: boolean;
  prayerLogsToday: PrayerSignal[];
  azkarLogsToday: AzkarSignal[];
  wirdLogsToday: WirdSignal[];
  quranLogsToday: QuranSignal[];
  milestones: PlanMilestone[];
  tasks: LifeTask[];
  learningLogsToday: LearningLog[];
  workoutLogsToday: WorkoutSignal[];
  healthRecordsToday: HealthRecordSignal[];
  proofLogsToday: PlanProofLog[];
  plansById: Map<string, GoalPlan>;
}): MomentumRingsSummary {
  const {
    todayStr,
    lowEnergyMode,
    prayerLogsToday,
    azkarLogsToday,
    wirdLogsToday,
    quranLogsToday,
    milestones,
    tasks,
    learningLogsToday,
    workoutLogsToday,
    healthRecordsToday,
    proofLogsToday,
    plansById,
  } = input;

  const faithMilestonesToday = milestones.filter(
    (m) =>
      m.isCompleted &&
      m.completedAt?.slice(0, 10) === todayStr &&
      plansById.get(m.planId)?.category === 'faith'
  ).length;
  const faithTasksToday = tasks.filter(
    (t) =>
      t.isCompleted &&
      t.completedAt?.slice(0, 10) === todayStr &&
      (t.spaceId === 'worship' || (t.planId && plansById.get(t.planId)?.category === 'faith'))
  ).length;
  const faithProofsToday = proofLogsToday.filter(
    (p) => p.planId && plansById.get(p.planId)?.category === 'faith'
  ).length;

  const faithScore =
    Math.min(5, prayerLogsToday.length) +
    azkarLogsToday.length +
    (wirdLogsToday.length > 0 ? 1 : 0) +
    (quranLogsToday.length > 0 ? 1 : 0) +
    faithMilestonesToday +
    faithTasksToday +
    faithProofsToday;
  const faithTarget = lowEnergyMode ? 3 : 6;

  const careerMilestonesToday = milestones.filter((m) => {
    if (!m.isCompleted || m.completedAt?.slice(0, 10) !== todayStr) return false;
    const cat = plansById.get(m.planId)?.category;
    return cat !== 'faith' && cat !== 'health';
  }).length;
  const careerTasksToday = tasks.filter((t) => {
    if (!t.isCompleted || t.completedAt?.slice(0, 10) !== todayStr) return false;
    if (t.spaceId === 'work' || t.spaceId === 'plans') return true;
    const cat = t.planId ? plansById.get(t.planId)?.category : undefined;
    return cat === 'career' || cat === 'personal' || cat === 'finance';
  }).length;
  const learningUnitsToday = Math.min(
    3,
    learningLogsToday.reduce((sum, l) => sum + (l.unitsCompleted || 0), 0)
  );
  const focusMinutesToday = tasks.reduce(
    (sum, t) => sum + getTaskFocusMinutesOnDate(t, todayStr),
    0
  );
  const focusScoreToday =
    focusMinutesToday >= 10 ? Math.min(3, Math.floor(focusMinutesToday / 15) + 1) : 0;

  const careerScore =
    careerMilestonesToday +
    careerTasksToday +
    learningUnitsToday +
    proofLogsToday.length +
    focusScoreToday;
  const careerTarget = lowEnergyMode ? 1 : 3;

  const healthMilestonesToday = milestones.filter(
    (m) =>
      m.isCompleted &&
      m.completedAt?.slice(0, 10) === todayStr &&
      plansById.get(m.planId)?.category === 'health'
  ).length;
  const healthTasksToday = tasks.filter(
    (t) =>
      t.isCompleted &&
      t.completedAt?.slice(0, 10) === todayStr &&
      (t.spaceId === 'health' || (t.planId && plansById.get(t.planId)?.category === 'health'))
  ).length;
  const healthRecordsScore = healthRecordsToday.reduce((sum, rec) => {
    if (rec.kind === 'session_instance' && (rec.data.status === 'completed' || rec.data.status === 'partial')) {
      return sum + 2;
    }
    if (rec.kind === 'nutrition_log' && (rec.data.status === 'yes' || rec.data.status === 'partial')) {
      return sum + 1;
    }
    return sum;
  }, 0);

  const healthScore =
    workoutLogsToday.length * 2 +
    healthMilestonesToday +
    healthTasksToday +
    healthRecordsScore;
  const healthTarget = lowEnergyMode ? 1 : 2;

  return {
    faithPct: clampPct((faithScore / faithTarget) * 100),
    careerPct: clampPct((careerScore / careerTarget) * 100),
    healthPct: clampPct((healthScore / healthTarget) * 100),
  };
}

export interface HeatmapInput {
  todayStr: string;
  milestones: PlanMilestone[];
  tasks: LifeTask[];
  learningLogs: LearningLog[];
  proofLogs: PlanProofLog[];
  prayerLogs: PrayerSignal[];
  azkarLogs: AzkarSignal[];
  wirdLogs: WirdSignal[];
  quranLogs: QuranSignal[];
  workoutLogs: WorkoutSignal[];
}

export function computeHeatmapWindow(
  input: HeatmapInput,
  windowDays = 30
): MomentumHeatmapSummary {
  const {
    todayStr,
    milestones,
    tasks,
    learningLogs,
    proofLogs,
    prayerLogs,
    azkarLogs,
    wirdLogs,
    quranLogs,
    workoutLogs,
  } = input;

  const safeDays = Math.max(7, Math.round(windowDays));
  const counts = new Map<string, number>();
  const bump = (date?: string | null, amount = 1) => {
    if (!date || amount <= 0) return;
    const key = date.slice(0, 10);
    counts.set(key, (counts.get(key) ?? 0) + amount);
  };

  for (const m of milestones) {
    if (m.isCompleted && m.completedAt) bump(m.completedAt, 1);
  }
  for (const t of tasks) {
    if (t.isCompleted && t.completedAt) bump(t.completedAt, 1);
    if (Array.isArray(t.recurringCompletionDates)) {
      for (const d of t.recurringCompletionDates) bump(d, 1);
    }
  }
  for (const log of learningLogs) bump(log.logDate, Math.max(1, log.unitsCompleted || 1));
  for (const p of proofLogs) bump(p.logDate, 1);
  for (const pr of prayerLogs) bump(pr.logDate, 1);
  for (const az of azkarLogs) bump(az.date, 1);
  for (const wi of wirdLogs) bump(wi.logDate, 1);
  for (const qr of quranLogs) bump(qr.logDate, 1);
  for (const wk of workoutLogs) bump(wk.completedAt, 1);

  const days: HeatmapDayActivity[] = [];
  for (let i = 0; i < safeDays; i += 1) {
    const date = addDaysToLocalDate(todayStr, -(safeDays - 1) + i);
    const count = counts.get(date) ?? 0;
    const level: 0 | 1 | 2 = count === 0 ? 0 : count <= 2 ? 1 : 2;
    days.push({ date, count, level });
  }

  const activeDaysCount = days.filter((d) => d.level >= 1).length;

  let streakDays = 0;
  let cursorIdx = days.length - 1;
  if (days[cursorIdx]?.level === 0) {
    cursorIdx -= 1;
  }
  while (cursorIdx >= 0 && days[cursorIdx].level >= 1) {
    streakDays += 1;
    cursorIdx -= 1;
  }

  return { days, streakDays, activeDaysCount };
}

export function compute30DayHeatmap(input: HeatmapInput): MomentumHeatmapSummary {
  return computeHeatmapWindow(input, 30);
}

export function computeRewardPoints(input: {
  milestones: PlanMilestone[];
  tasks: LifeTask[];
  learningLogs: LearningLog[];
  proofLogs: PlanProofLog[];
  claimedPoints?: number;
}): RewardPointsBreakdown {
  const fromMilestones = input.milestones.filter((m) => m.isCompleted).length * 40;
  const fromTasks = input.tasks.filter((t) => t.isCompleted && Boolean(t.planId)).length * 15;
  const fromLearning =
    input.learningLogs.reduce((sum, l) => sum + Math.max(0, l.unitsCompleted || 0), 0) * 10;
  const fromFocusMinutes = input.tasks.reduce(
    (sum, t) => sum + Math.max(0, getTaskFocusMinutes(t)),
    0
  );
  const fromProofLogs = input.proofLogs.reduce(
    (sum, p) => sum + Math.max(0, p.pointsAwarded || 0),
    0
  );
  const earnedTotal =
    fromMilestones + fromTasks + fromLearning + fromFocusMinutes + fromProofLogs;
  const claimedPoints = Math.max(0, input.claimedPoints ?? 0);

  return {
    earnedTotal,
    claimedPoints,
    total: Math.max(0, earnedTotal - claimedPoints),
    fromMilestones,
    fromTasks,
    fromLearning,
    fromFocusMinutes,
    fromProofLogs,
  };
}
