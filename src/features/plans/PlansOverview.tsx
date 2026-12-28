import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { liveQuery } from 'dexie';
import { AnimatePresence, motion } from 'framer-motion';
import NumberFlow from '@number-flow/react';
import { ActivityCalendar } from 'react-activity-calendar';
import { PolarAngleAxis, RadialBar, RadialBarChart } from 'recharts';
import {
  CheckCircle,
  Compass,
  GraduationCap,
  Lock,
  MoonStars,
  Sparkle,
} from '@phosphor-icons/react';
import { toast } from 'sonner';
import {
  ArrowLeft,
  ArrowRight,
  BatteryLow,
  BookOpen,
  Database,
  PauseCircle,
  PenLine,
  Play,
  Plus,
  Snowflake,
  Sparkles,
  Timer,
  Trash2,
  Wallet,
} from 'lucide-react';
import { db } from '../../db/database';
import type {
  GoalPlan,
  LearningItem,
  LearningLog,
  LifeTask,
  PlanMilestone,
} from '../../types';
import {
  calculatePlanProgress,
  createPlan,
  getPlanNextStep,
  toggleMilestoneCompletion,
  updatePlan,
  type PlanNextStep,
} from '../../db/goalPlanQueries';
import { toggleTaskCompletion } from '../../db/taskQueries';
import { logLearningProgress, setLearningCompletedUnits } from '../../db/learningQueries';
import { getUnitLabelAr } from '../../db/learningPacingStore';
import {
  PLAN_META_CHANGED_EVENT,
  getLastWeeklyReviewDate,
  getTotalClaimedRewardPoints,
  incrementPlanFinancialAmount,
  isLowEnergyModeToday,
  isWipBannerSnoozed,
  loadPlanProofLogs,
  savePlanFinancialMeta,
  setLowEnergyModeToday,
  snoozeWipBanner,
  type PlanProofLog,
} from '../../db/planMetaStore';
import {
  clearPlansDemoData,
  hasPlansDemoData,
  seedPlansDemoData,
} from '../../db/plansDemoData';
import { AmbientPattern } from '../../components/ui/AmbientPattern';
import { ConfirmOverlay } from '../../components/ui/ResponsiveOverlay';
import { getLocalDateString } from '../../utils/dateUtils';
import { celebrateCalmly } from '../../utils/celebrate';
import { cn } from '../../lib/utils';
import { PlanModal } from './list/PlanModal';
import { WeeklyReviewOverlay } from './components/WeeklyReviewOverlay';
import { PlanCategoryIcon } from './components/PlanCategoryIcon';
import { CompanionAvatar } from './components/CompanionAvatar';
import { WarmStreakFlame, WarmTrophyBadge } from './components/LottieOrFallback';
import { RewardVaultOverlay } from './components/RewardVaultOverlay';
import { DailyShutdownOverlay } from './components/DailyShutdownOverlay';
import {
  HeroFocusTimerOverlay,
  HeroProofLogOverlay,
} from './components/HeroSessionOverlays';
import { PlansNotificationBell } from './sharing/PlansNotificationBell';
import { PartnerPulseCard } from './sharing/PartnerPulseCard';
import { PLAN_CATEGORY_THEME } from './planCategoryTheme';
import {
  CATEGORY_LABELS_AR,
  buildHeroMiniStepper,
  computeHeatmapWindow,
  computeMomentumRings,
  computePredictiveEta,
  computeRewardPoints,
  getCompanionSpeech,
  pickSmartContextHero,
  type AzkarSignal,
  type EnrichedPlanEntry,
  type HealthRecordSignal,
  type PrayerSignal,
  type QuranSignal,
  type SmartHeroRecommendation,
  type WirdSignal,
  type WorkoutSignal,
} from './planCockpitEngine';

const SPACE_LABEL_MAP: Record<string, string> = {
  worship: 'العبادات',
  work: 'العمل والتعلم',
  personal: 'شخصي',
  plans: 'الخطط',
  health: 'الصحة',
  home: 'المنزل',
};

const ARABIC_MONTH_LABELS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

interface ShareGrantSignal {
  status: string;
  invitedEmail?: string | null;
  partnerDisplayName?: string | null;
  goalPlanId?: string | null;
}

interface CockpitRawSnapshot {
  plans: GoalPlan[];
  milestones: PlanMilestone[];
  tasks: LifeTask[];
  learningItems: LearningItem[];
  learningLogs: LearningLog[];
  prayerLogs: PrayerSignal[];
  azkarLogs: AzkarSignal[];
  wirdLogs: WirdSignal[];
  quranLogs: QuranSignal[];
  workoutLogs: WorkoutSignal[];
  healthRecords: HealthRecordSignal[];
  streakFreezes: number;
  shareGrants: ShareGrantSignal[];
  progressMap: Record<string, number>;
  nextStepMap: Record<string, PlanNextStep>;
  demoExists: boolean;
}

function formatNextStepPreview(entry: EnrichedPlanEntry): string {
  const { nextStep } = entry;
  if (!nextStep) return 'لا توجد خطوات متبقية حالياً';
  if (nextStep.kind === 'milestone') return nextStep.milestone.title;
  if (nextStep.kind === 'task') return nextStep.task.title;
  if (nextStep.kind === 'learning') {
    return `${nextStep.item.title} (${getUnitLabelAr(nextStep.item.unitLabel)} #${nextStep.item.completedUnits + 1})`;
  }
  return `الرصيد الحالي: ${nextStep.meta.currentAmount.toLocaleString('en-US')} ${nextStep.meta.currency}`;
}

export const PlansOverview: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const todayStr = useMemo(() => getLocalDateString(), []);

  const [snapshot, setSnapshot] = useState<CockpitRawSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : true
  );
  const [metaVersion, setMetaVersion] = useState(0);
  const [lowEnergyMode, setLowEnergyMode] = useState<boolean>(() => isLowEnergyModeToday(todayStr));
  const [proofLogs, setProofLogs] = useState<PlanProofLog[]>(() => loadPlanProofLogs());
  const [claimedPoints, setClaimedPoints] = useState<number>(() => getTotalClaimedRewardPoints());
  const [wipSnoozed, setWipSnoozed] = useState<boolean>(() => isWipBannerSnoozed('plans'));
  const [lastReviewDate, setLastReviewDate] = useState<string | null>(() => getLastWeeklyReviewDate());

  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [isVaultOpen, setIsVaultOpen] = useState(false);
  const [isShutdownOpen, setIsShutdownOpen] = useState(false);
  const [clearDemoOpen, setClearDemoOpen] = useState(false);

  const [focusOverlay, setFocusOverlay] = useState<{ open: boolean; minutes: number }>({
    open: false,
    minutes: 45,
  });
  const [proofOverlayOpen, setProofOverlayOpen] = useState(false);

  const [customAmountPlanId, setCustomAmountPlanId] = useState<string | null>(null);
  const [customAmountText, setCustomAmountText] = useState('');
  const [floatingDelta, setFloatingDelta] = useState<{
    planId: string;
    text: string;
    key: number;
  } | null>(null);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncTheme = () => {
      setIsDark(document.documentElement.classList.contains('dark'));
    };
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, []);

  const loadSnapshot = useCallback(async (): Promise<CockpitRawSnapshot> => {
    const [
      plans,
      milestones,
      tasks,
      learningItems,
      learningLogs,
      prayerLogs,
      azkarLogs,
      wirdLogs,
      quranLogs,
      workoutLogs,
      healthRecords,
      worshipSettingsList,
      rawShareGrants,
      demoExists,
    ] = await Promise.all([
      db.plans.toArray(),
      db.planMilestones.toArray(),
      db.tasks.toArray(),
      db.learningItems.toArray(),
      db.learningLogs.toArray(),
      db.prayerDailyLogs.toArray(),
      db.azkarLogs.toArray(),
      db.wirdLogs.toArray(),
      db.quranLogs.toArray(),
      db.workoutLogs.toArray(),
      db.healthRecords.toArray(),
      db.worshipSettings.toArray(),
      db.shareGrants.toArray(),
      hasPlansDemoData(),
    ]);

    const activePlans = plans.filter((p) => p.status === 'active');
    const progressMap: Record<string, number> = {};
    const nextStepMap: Record<string, PlanNextStep> = {};

    await Promise.all(
      activePlans.map(async (plan) => {
        const [prog, next] = await Promise.all([
          calculatePlanProgress(plan.id),
          getPlanNextStep(plan.id),
        ]);
        progressMap[plan.id] = prog;
        nextStepMap[plan.id] = next;
      })
    );

    const shareGrants: ShareGrantSignal[] = rawShareGrants.map((grant) => {
      const candidate = grant as ShareGrantSignal;
      return {
        status: candidate.status,
        invitedEmail: candidate.invitedEmail,
        partnerDisplayName: candidate.partnerDisplayName ?? null,
        goalPlanId: candidate.goalPlanId ?? null,
      };
    });

    const streakFreezes =
      worshipSettingsList.length > 0 &&
      typeof worshipSettingsList[0].streakFreezeCount === 'number'
        ? worshipSettingsList[0].streakFreezeCount
        : 2;

    return {
      plans,
      milestones,
      tasks,
      learningItems,
      learningLogs,
      prayerLogs: prayerLogs.map((l) => ({ logDate: l.logDate })),
      azkarLogs: azkarLogs.map((l) => ({
        date: l.date,
        isFullyCompleted: l.isFullyCompleted,
      })),
      wirdLogs: wirdLogs.map((l) => ({ logDate: l.logDate })),
      quranLogs: quranLogs.map((l) => ({ logDate: l.logDate })),
      workoutLogs: workoutLogs.map((l) => ({ completedAt: l.completedAt })),
      healthRecords: healthRecords.map((r) => ({
        kind: r.kind,
        data: r.data as { date?: string; status?: string },
      })),
      streakFreezes,
      shareGrants,
      progressMap,
      nextStepMap,
      demoExists,
    };
  }, []);

  useEffect(() => {
    const sub = liveQuery(() => loadSnapshot()).subscribe({
      next: (nextSnap) => {
        setSnapshot(nextSnap);
        setLoading(false);
      },
      error: (err) => {
        console.error('Failed to load plans cockpit:', err);
        setLoading(false);
      },
    });
    return () => sub.unsubscribe();
  }, [loadSnapshot]);

  useEffect(() => {
    const handleMeta = () => {
      setWipSnoozed(isWipBannerSnoozed('plans'));
      setLastReviewDate(getLastWeeklyReviewDate());
      setLowEnergyMode(isLowEnergyModeToday(todayStr));
      setProofLogs(loadPlanProofLogs());
      setClaimedPoints(getTotalClaimedRewardPoints());
      setMetaVersion((v) => v + 1);
      void loadSnapshot().then((nextSnap) => setSnapshot(nextSnap));
    };
    window.addEventListener(PLAN_META_CHANGED_EVENT, handleMeta);
    return () => window.removeEventListener(PLAN_META_CHANGED_EVENT, handleMeta);
  }, [loadSnapshot, todayStr]);

  const plansById = useMemo(() => {
    const map = new Map<string, GoalPlan>();
    if (!snapshot) return map;
    for (const p of snapshot.plans) map.set(p.id, p);
    return map;
  }, [snapshot]);

  const activeCourses = useMemo(() => {
    if (!snapshot) return [] as LearningItem[];
    return snapshot.learningItems
      .filter((c) => c.status === 'active' && c.completedUnits < c.totalUnits)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [snapshot]);

  const enrichedPlans = useMemo<EnrichedPlanEntry[]>(() => {
    if (!snapshot) return [];
    const active = snapshot.plans
      .filter((p) => p.status === 'active')
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    return active.map((plan) => {
      const progress = snapshot.progressMap[plan.id] ?? 0;
      const nextStep = snapshot.nextStepMap[plan.id] ?? null;
      const planMs = snapshot.milestones.filter((m) => m.planId === plan.id);
      const planTasks = snapshot.tasks.filter((t) => t.planId === plan.id);
      const planLearning = snapshot.learningItems.filter(
        (item) => item.goalPlanId === plan.id && item.status !== 'archived'
      );

      const etaLabel = computePredictiveEta({
        plan,
        progress,
        milestones: planMs,
        tasks: planTasks,
        linkedLearning: planLearning,
        learningLogs: snapshot.learningLogs,
        lowEnergyMode,
        todayStr,
      });

      const partnerInitials = snapshot.shareGrants
        .filter(
          (g) =>
            g.goalPlanId === plan.id &&
            (g.status === 'accepted' || g.status === 'pending' || g.status === 'active')
        )
        .map((g) => {
          const label = (g.partnerDisplayName || g.invitedEmail || '').trim();
          return label ? label[0].toUpperCase() : 'ش';
        });

      const remainingStepsCount =
        planMs.filter((m) => !m.isCompleted).length +
        planTasks.filter((t) => !t.isCompleted && !t.isRecurring && !t.milestoneId).length;

      return {
        plan,
        progress,
        nextStep,
        etaLabel,
        partnerInitials,
        remainingStepsCount,
      };
    });
    // metaVersion ensures recomputation after localStorage financial updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot, lowEnergyMode, todayStr, metaVersion]);

  const heroRecommendation = useMemo(
    () =>
      pickSmartContextHero({
        enrichedPlans,
        activeCourses,
        lowEnergyMode,
      }),
    [enrichedPlans, activeCourses, lowEnergyMode]
  );

  const heroMiniStepper = useMemo(() => {
    if (!snapshot) return [];
    return buildHeroMiniStepper({
      recommendation: heroRecommendation,
      milestones: snapshot.milestones,
      tasks: snapshot.tasks,
    });
  }, [snapshot, heroRecommendation]);

  const momentumRings = useMemo(() => {
    if (!snapshot) return { faithPct: 0, careerPct: 0, healthPct: 0 };
    return computeMomentumRings({
      todayStr,
      lowEnergyMode,
      prayerLogsToday: snapshot.prayerLogs.filter((l) => l.logDate === todayStr),
      azkarLogsToday: snapshot.azkarLogs.filter((l) => l.date === todayStr),
      wirdLogsToday: snapshot.wirdLogs.filter((l) => l.logDate === todayStr),
      quranLogsToday: snapshot.quranLogs.filter((l) => l.logDate === todayStr),
      milestones: snapshot.milestones,
      tasks: snapshot.tasks,
      learningLogsToday: snapshot.learningLogs.filter((l) => l.logDate === todayStr),
      workoutLogsToday: snapshot.workoutLogs.filter(
        (l) => l.completedAt?.slice(0, 10) === todayStr
      ),
      healthRecordsToday: snapshot.healthRecords.filter((r) => r.data.date === todayStr),
      proofLogsToday: proofLogs.filter((p) => p.logDate === todayStr),
      plansById,
    });
  }, [snapshot, todayStr, lowEnergyMode, proofLogs, plansById]);

  const heatmapBaseInput = useMemo(() => {
    if (!snapshot) return null;
    return {
      todayStr,
      milestones: snapshot.milestones,
      tasks: snapshot.tasks,
      learningLogs: snapshot.learningLogs,
      proofLogs,
      prayerLogs: snapshot.prayerLogs,
      azkarLogs: snapshot.azkarLogs,
      wirdLogs: snapshot.wirdLogs,
      quranLogs: snapshot.quranLogs,
      workoutLogs: snapshot.workoutLogs,
    };
  }, [snapshot, todayStr, proofLogs]);

  const heatmap30 = useMemo(
    () =>
      heatmapBaseInput
        ? computeHeatmapWindow(heatmapBaseInput, 30)
        : { days: [], streakDays: 0, activeDaysCount: 0 },
    [heatmapBaseInput]
  );

  const heatmapStrip = useMemo(
    () =>
      heatmapBaseInput
        ? computeHeatmapWindow(heatmapBaseInput, 196)
        : { days: [], streakDays: 0, activeDaysCount: 0 },
    [heatmapBaseInput]
  );

  const todayActivityCount = heatmap30.days[heatmap30.days.length - 1]?.count ?? 0;

  const companion = useMemo(
    () =>
      getCompanionSpeech({
        hour: new Date().getHours(),
        todayActivityCount,
        streakDays: heatmap30.streakDays,
        lowEnergyMode,
        hasPlans: enrichedPlans.length > 0 || activeCourses.length > 0,
      }),
    [todayActivityCount, heatmap30.streakDays, lowEnergyMode, enrichedPlans.length, activeCourses.length]
  );

  const rewardPoints = useMemo(() => {
    if (!snapshot) {
      return {
        earnedTotal: 0,
        claimedPoints: 0,
        total: 0,
        fromMilestones: 0,
        fromTasks: 0,
        fromLearning: 0,
        fromFocusMinutes: 0,
        fromProofLogs: 0,
      };
    }
    return computeRewardPoints({
      milestones: snapshot.milestones,
      tasks: snapshot.tasks,
      learningLogs: snapshot.learningLogs,
      proofLogs,
      claimedPoints,
    });
  }, [snapshot, proofLogs, claimedPoints]);

  const unfinishedPlanTasksToday = useMemo(() => {
    if (!snapshot) return [] as LifeTask[];
    return snapshot.tasks.filter(
      (t) =>
        !t.isCompleted &&
        !t.isRecurring &&
        !t.isSomeday &&
        (Boolean(t.planId) || t.spaceId === 'plans') &&
        (!t.dueDate || t.dueDate <= todayStr)
    );
  }, [snapshot, todayStr]);

  const ringsChartData = useMemo(
    () => [
      { name: 'صحي', value: momentumRings.healthPct, fill: '#06b6d4' },
      { name: 'مهني', value: momentumRings.careerPct, fill: '#3b82f6' },
      { name: 'إيماني', value: momentumRings.faithPct, fill: '#10b981' },
    ],
    [momentumRings]
  );

  const isAfterEightPm = new Date().getHours() >= 20;

  const isReviewSuggested = useMemo(() => {
    const dow = new Date().getDay();
    if (dow === 4 || dow === 5) return lastReviewDate !== todayStr;
    if (!lastReviewDate) return false;
    const diffDays =
      (Date.parse(`${todayStr}T00:00:00`) - Date.parse(`${lastReviewDate}T00:00:00`)) / 86_400_000;
    return diffDays >= 7;
  }, [lastReviewDate, todayStr]);

  const showWipBanner = enrichedPlans.length > 3 && !wipSnoozed;

  const handleToggleLowEnergy = () => {
    const next = !lowEnergyMode;
    setLowEnergyMode(next);
    setLowEnergyModeToday(next, todayStr);
    toast(
      next
        ? 'تم تفعيل وضع الحد الأدنى — أهداف اليوم مخففة لحماية طاقتك'
        : 'تمت العودة للوضع المعتاد'
    );
  };

  const completeRecommendationStep = useCallback(
    async (options: { markStepDone: boolean; recommendation: SmartHeroRecommendation }) => {
      if (!options.markStepDone) return;
      const rec = options.recommendation;
      if (rec.course) {
        const course = rec.course;
        const step =
          course.itemType === 'book' || course.unitLabel === 'page'
            ? Math.max(5, Math.min(10, course.targetDailyUnits || 10))
            : 1;
        await logLearningProgress({
          learningItemId: course.id,
          unitsCompleted: step,
          logDate: todayStr,
        });
        return;
      }

      if (!rec.plan || !rec.nextStep) return;
      if (rec.nextStep.kind === 'milestone') {
        await toggleMilestoneCompletion(rec.nextStep.milestone.id);
      } else if (rec.nextStep.kind === 'task') {
        await toggleTaskCompletion(rec.nextStep.task.id, todayStr);
      } else if (rec.nextStep.kind === 'learning') {
        const course = rec.nextStep.item;
        const step =
          course.itemType === 'book' || course.unitLabel === 'page'
            ? Math.max(5, Math.min(10, course.targetDailyUnits || 10))
            : 1;
        await logLearningProgress({
          learningItemId: course.id,
          unitsCompleted: step,
          logDate: todayStr,
        });
      }
    },
    [todayStr]
  );

  const handleFinancialIncrement = async (plan: GoalPlan, delta: number) => {
    if (!Number.isFinite(delta) || delta <= 0) return;
    const updated = incrementPlanFinancialAmount(plan.id, delta);
    if (!updated) return;

    const stamp = Date.now();
    setFloatingDelta({
      planId: plan.id,
      text: `+${delta.toLocaleString('en-US')} ${updated.currency}`,
      key: stamp,
    });
    window.setTimeout(() => {
      setFloatingDelta((curr) => (curr?.key === stamp ? null : curr));
    }, 850);

    if (updated.currentAmount >= updated.targetAmount) {
      celebrateCalmly('goal');
      toast.success(`مبارك — حققت هدف «${plan.title}» بالكامل`);
    } else {
      toast.success(
        `تمت إضافة ${delta.toLocaleString('en-US')} ${updated.currency} لهدف «${plan.title}»`,
        {
          action: {
            label: 'تراجع',
            onClick: () => {
              incrementPlanFinancialAmount(plan.id, -delta);
            },
          },
        }
      );
    }
    setCustomAmountPlanId(null);
    setCustomAmountText('');
  };

  const handleParkPlan = async (plan: GoalPlan) => {
    await updatePlan(plan.id, { status: 'paused' });
    toast(`تم نقل «${plan.title}» لقائمة الانتظار لحماية تركيزك`, {
      action: {
        label: 'تراجع',
        onClick: () => {
          void updatePlan(plan.id, { status: 'active' });
        },
      },
    });
  };

  const handleQuickLogCourse = async (course: LearningItem) => {
    const prevUnits = course.completedUnits;
    const isBook = course.itemType === 'book' || course.unitLabel === 'page';
    const step = isBook ? Math.max(5, Math.min(10, course.targetDailyUnits || 10)) : 1;
    const res = await logLearningProgress({
      learningItemId: course.id,
      unitsCompleted: step,
      logDate: todayStr,
    });
    if (!res) return;

    if (res.item.completedUnits >= res.item.totalUnits) {
      celebrateCalmly('goal');
      toast.success(`مبارك — أتممت «${course.title}»`);
    } else {
      toast.success(`+${step} ${getUnitLabelAr(course.unitLabel)} في «${course.title}»`, {
        action: {
          label: 'تراجع',
          onClick: () => {
            void setLearningCompletedUnits({
              learningItemId: course.id,
              completedUnits: prevUnits,
              logDate: todayStr,
            });
          },
        },
      });
    }
  };

  const handleQuickStartPreset = async (preset: 'baqarah' | 'dotnet' | 'bike') => {
    if (preset === 'baqarah') {
      await createPlan(
        {
          title: 'حفظ وتدبر سورة البقرة',
          category: 'faith',
          description: 'حفظ هادئ ومراجعة منتظمة لتسميع الخميس.',
          status: 'active',
        },
        [
          { title: 'الجزء الأول (آية 1 إلى 141)', order: 1 },
          { title: 'الجزء الثاني (آية 142 إلى 252)', order: 2 },
          { title: 'خواتيم السورة وتثبيت الحفظ كاملاً', order: 3 },
        ]
      );
    } else if (preset === 'dotnet') {
      await createPlan(
        {
          title: 'مسار .NET Full-Stack',
          category: 'career',
          description: 'تعلم ASP.NET Core و EF Core ببناء الـ Backend الخاص بالتطبيق.',
          status: 'active',
        },
        [
          { title: 'أساسيات Web API و Routing', order: 1 },
          { title: 'الربط مع Database عبر EF Core', order: 2 },
          { title: 'Authentication وبناء API التطبيق', order: 3 },
        ]
      );
    } else {
      const created = await createPlan({
        title: 'شراء عجلة',
        category: 'finance',
        description: 'للذهاب للمسجد والحركة اليومية.',
        status: 'active',
      });
      savePlanFinancialMeta(created.id, { targetAmount: 5000, currentAmount: 0, currency: 'ج.م' });
    }
    toast.success('تم تفعيل الهدف في لوحة التركيز');
  };

  const handleLoadDemoData = async () => {
    const res = await seedPlansDemoData(todayStr);
    toast.success(`تم تحميل البيانات التجريبية (${res.plans} خطط · ${res.courses} دورات)`);
  };

  const handleClearDemoData = async () => {
    await clearPlansDemoData();
    setClearDemoOpen(false);
    toast('تم مسح البيانات التجريبية فقط بأمان');
  };

  useEffect(() => {
    const action = searchParams.get('action');
    if (!action) return;
    if (action === 'vault') setIsVaultOpen(true);
    else if (action === 'shutdown') setIsShutdownOpen(true);
    else if (action === 'review') setIsReviewOpen(true);
    setSearchParams(
      (curr) => {
        const next = new URLSearchParams(curr);
        next.delete('action');
        return next;
      },
      { replace: true }
    );
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    const openVault = () => setIsVaultOpen(true);
    const openShutdown = () => setIsShutdownOpen(true);
    const openReview = () => setIsReviewOpen(true);
    window.addEventListener('plans:open-vault', openVault);
    window.addEventListener('plans:open-shutdown', openShutdown);
    window.addEventListener('plans:open-review', openReview);
    return () => {
      window.removeEventListener('plans:open-vault', openVault);
      window.removeEventListener('plans:open-shutdown', openShutdown);
      window.removeEventListener('plans:open-review', openReview);
    };
  }, []);

  const activePlansGridCols =
    enrichedPlans.length === 1
      ? 'grid-cols-1'
      : enrichedPlans.length === 2
        ? 'grid-cols-1 md:grid-cols-2'
        : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3';

  return (
    <div dir="rtl" className="w-full pb-20 text-right font-['Tajawal']">
      {/* Sticky Single-Row Topbar */}
      <header className="sticky top-0 md:static z-[var(--z-sticky)] -mx-4 sm:-mx-6 lg:-mx-8 mb-5 flex items-center justify-between gap-2 border-b border-border-default bg-bg-surface/92 px-3.5 py-2.5 backdrop-blur-md sm:px-5 sm:py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/spaces')}
            aria-label="العودة إلى المساحات"
            className="md:hidden min-h-11 min-w-11 rounded-xl border border-border-default bg-bg-subtle text-text-secondary hover:text-text-primary flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ArrowRight className="size-4" strokeWidth={1.75} />
          </button>

          <div className="size-9 rounded-xl bg-space-soft text-space-text flex items-center justify-center shrink-0">
            <Compass className="size-5" weight="duotone" />
          </div>

          <h1 className="text-lg sm:text-2xl font-black tracking-tight text-text-primary truncate">
            الخطط والأهداف
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Plans Notification Bell */}
          <PlansNotificationBell />

          {/* Reward Vault Pill (Warm animated trophy) */}
          <button
            type="button"
            onClick={() => setIsVaultOpen(true)}
            aria-label="فتح خزنة المكافآت"
            className="min-h-11 px-3 rounded-xl border border-border-default bg-bg-subtle hover:border-amber-500/40 text-text-primary inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <WarmTrophyBadge className="size-5 shrink-0" />
            <NumberFlow
              value={rewardPoints.total}
              locales="en-US"
              className="font-mono tabular-nums text-xs font-black"
            />
          </button>

          {/* Daily Shutdown Pill (Wired to real DailyShutdownOverlay) */}
          <button
            type="button"
            onClick={() => setIsShutdownOpen(true)}
            aria-label="إغلاق اليوم"
            className={cn(
              'min-h-11 px-3 sm:px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
              isAfterEightPm
                ? 'border-space-border bg-space-soft text-space-text'
                : 'border-border-default bg-bg-subtle text-text-secondary hover:border-space-border hover:text-text-primary'
            )}
          >
            <MoonStars className="size-4.5 shrink-0" weight="duotone" />
            <span className="hidden sm:inline">إغلاق اليوم</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
          <div className="lg:col-span-8 h-60 rounded-3xl border border-border-default bg-bg-surface animate-pulse" />
          <div className="lg:col-span-4 h-60 rounded-3xl border border-border-default bg-bg-surface animate-pulse" />
          <div className="lg:col-span-12 h-32 rounded-2xl border border-border-default bg-bg-surface animate-pulse" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
          {/* 1.1 Smart Context Hero Card (lg:col-span-8) with Companion & Mini Stepper */}
          <section className="lg:col-span-8 rounded-3xl border border-border-default bg-bg-surface p-5 sm:p-6 relative overflow-hidden shrink-0 shadow-[var(--shadow-card)] flex flex-col justify-between gap-4">
            <AmbientPattern variant="dots" tone="primary" className="opacity-[0.04]" />

            {heroRecommendation ? (
              <div className="relative z-10 flex flex-col justify-between gap-4 h-full">
                {/* Companion Row + Context Pill */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <CompanionAvatar
                    message={companion.message}
                    mood={companion.mood}
                    compact
                  />

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <span className="bg-bg-subtle text-text-muted text-[11px] font-bold px-2.5 py-1 rounded-full inline-flex items-center gap-1.5">
                      <Sparkle className="size-3.5 shrink-0 text-amber-500" weight="duotone" />
                      <span>{heroRecommendation.contextLabel}</span>
                    </span>
                    {lowEnergyMode && (
                      <span className="bg-amber-500/12 text-amber-700 dark:text-amber-300 text-[11px] font-bold px-2.5 py-1 rounded-full inline-flex items-center gap-1">
                        <BatteryLow className="size-3.5 shrink-0" strokeWidth={1.75} />
                        <span>حد أدنى</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Title & Why Anchor */}
                <div className="space-y-1">
                  <h2 className="text-lg sm:text-xl font-black leading-snug text-text-primary">
                    {heroRecommendation.stepTitle}
                  </h2>
                  <p className="text-xs sm:text-sm text-text-muted leading-relaxed max-w-2xl">
                    {heroRecommendation.whyAnchor}
                  </p>
                </div>

                {/* Mini 3-Step Roadmap Preview (Flat hairline stepper) */}
                {heroMiniStepper.length > 0 && (
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar border-t border-border-subtle pt-3">
                    {heroMiniStepper.map((stepNode, idx) => (
                      <React.Fragment key={stepNode.id}>
                        <div className="flex items-center gap-1.5 shrink-0 max-w-[200px]">
                          {stepNode.state === 'completed' ? (
                            <CheckCircle
                              className="size-4 text-emerald-500 shrink-0"
                              weight="duotone"
                            />
                          ) : stepNode.state === 'active' ? (
                            <span className="relative flex size-2.5 shrink-0">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-space-primary opacity-60" />
                              <span className="relative inline-flex rounded-full size-2.5 bg-space-primary" />
                            </span>
                          ) : (
                            <Lock className="size-3.5 text-text-muted shrink-0" weight="duotone" />
                          )}
                          <span
                            className={cn(
                              'text-[11px] truncate',
                              stepNode.state === 'completed'
                                ? 'text-text-muted line-through'
                                : stepNode.state === 'active'
                                  ? 'text-text-primary font-bold'
                                  : 'text-text-muted'
                            )}
                          >
                            {stepNode.title}
                          </span>
                        </div>
                        {idx < heroMiniStepper.length - 1 && (
                          <span
                            aria-hidden="true"
                            className="h-px w-4 bg-border-strong shrink-0"
                          />
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                )}

                {/* Action Row */}
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setFocusOverlay({ open: true, minutes: heroRecommendation.primaryMinutes })
                    }
                    className="min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs sm:text-sm font-black inline-flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <Play className="size-4 shrink-0" strokeWidth={1.75} />
                    <span>ابدأ جلسة ({heroRecommendation.primaryMinutes} د)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setFocusOverlay({ open: true, minutes: heroRecommendation.warmupMinutes })
                    }
                    className="min-h-11 px-4 rounded-xl border border-border-default bg-bg-subtle hover:border-space-border text-text-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Timer className="size-4 shrink-0 text-text-secondary" strokeWidth={1.75} />
                    <span>تسخين ({heroRecommendation.warmupMinutes} د)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setProofOverlayOpen(true)}
                    className="min-h-11 px-3.5 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-subtle text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <PenLine className="size-3.5 shrink-0" strokeWidth={1.75} />
                    <span>توثيق إنجاز</span>
                  </button>
                </div>
              </div>
            ) : (
              /* Serene Empty State inside Hero */
              <div className="relative z-10 flex flex-col justify-between gap-4 h-full">
                <CompanionAvatar message={companion.message} mood={companion.mood} />

                <div className="space-y-1">
                  <h2 className="text-lg sm:text-xl font-black leading-snug text-text-primary">
                    صفحة بيضاء هادئة
                  </h2>
                  <p className="text-xs sm:text-sm text-text-muted leading-relaxed max-w-xl">
                    ابدأ بخطة واحدة فقط تهمك هذا الشهر — أي فكرة أخرى يمكنك حفظها في قائمة الانتظار بأمان دون ضغط.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsPlanModalOpen(true)}
                    className="min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs sm:text-sm font-black inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Plus className="size-4 shrink-0" strokeWidth={1.75} />
                    <span>إنشاء خطة جديدة</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleLoadDemoData()}
                    className="min-h-11 px-4 rounded-xl border border-border-default bg-bg-subtle hover:border-space-border text-text-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Database className="size-4 shrink-0 text-text-secondary" strokeWidth={1.75} />
                    <span>تجربة ببيانات جاهزة</span>
                  </button>
                </div>

                <div className="border-t border-border-subtle pt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleQuickStartPreset('baqarah')}
                    className="min-h-10 px-3 rounded-xl border border-border-default bg-bg-subtle hover:border-emerald-500/40 text-xs font-bold text-text-primary inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <BookOpen className="size-3.5 text-emerald-500" strokeWidth={1.75} />
                    <span>حفظ سورة البقرة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleQuickStartPreset('dotnet')}
                    className="min-h-10 px-3 rounded-xl border border-border-default bg-bg-subtle hover:border-blue-500/40 text-xs font-bold text-text-primary inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <PlanCategoryIcon category="career" className="size-4 text-blue-500" />
                    <span>مسار .NET Full-Stack</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleQuickStartPreset('bike')}
                    className="min-h-10 px-3 rounded-xl border border-border-default bg-bg-subtle hover:border-amber-500/40 text-xs font-bold text-text-primary inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Wallet className="size-3.5 text-amber-500" strokeWidth={1.75} />
                    <span>ادخار لشراء عجلة</span>
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* 1.2 Compact Momentum Card (lg:col-span-4, max ~260-280px height on desktop!) */}
          <section className="lg:col-span-4 lg:max-h-[280px] rounded-3xl border border-border-default bg-bg-surface p-5 flex flex-col justify-between gap-3.5 shadow-[var(--shadow-card)] shrink-0">
            {/* Compact Top Row: 3 Rings + Side Legend */}
            <div className="flex items-center gap-4">
              <div className="shrink-0 flex items-center justify-center" dir="ltr">
                <RadialBarChart
                  width={112}
                  height={112}
                  cx="50%"
                  cy="50%"
                  innerRadius="36%"
                  outerRadius="100%"
                  barSize={8}
                  data={ringsChartData}
                  startAngle={90}
                  endAngle={-270}
                >
                  <PolarAngleAxis type="number" domain={[0, 100]} angleAxisId={0} tick={false} />
                  <RadialBar
                    background={{ fill: isDark ? '#131c2e' : '#f1f5f9' }}
                    dataKey="value"
                    cornerRadius={999}
                  />
                </RadialBarChart>
              </div>

              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-text-secondary font-medium">
                    <span className="size-2.5 rounded-full bg-emerald-500 shrink-0" />
                    <span>إيماني</span>
                  </span>
                  <NumberFlow
                    value={momentumRings.faithPct}
                    suffix="%"
                    locales="en-US"
                    className="font-mono tabular-nums text-xs font-bold text-text-primary"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-text-secondary font-medium">
                    <span className="size-2.5 rounded-full bg-blue-500 shrink-0" />
                    <span>مهني</span>
                  </span>
                  <NumberFlow
                    value={momentumRings.careerPct}
                    suffix="%"
                    locales="en-US"
                    className="font-mono tabular-nums text-xs font-bold text-text-primary"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-text-secondary font-medium">
                    <span className="size-2.5 rounded-full bg-cyan-500 shrink-0" />
                    <span>صحي</span>
                  </span>
                  <NumberFlow
                    value={momentumRings.healthPct}
                    suffix="%"
                    locales="en-US"
                    className="font-mono tabular-nums text-xs font-bold text-text-primary"
                  />
                </div>
              </div>
            </div>

            {/* Middle Row: Warm Streak Flame + Freeze */}
            <div className="border-t border-border-subtle pt-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-text-primary">
                <WarmStreakFlame active={heatmap30.streakDays > 0} className="size-5 shrink-0" />
                <NumberFlow
                  value={heatmap30.streakDays}
                  locales="en-US"
                  className="font-mono tabular-nums text-sm font-black"
                />
                <span className="text-text-muted font-medium">يوم متواصل</span>
              </div>

              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-text-muted font-mono tabular-nums">
                <Snowflake className="size-3.5 text-cyan-500 shrink-0" strokeWidth={1.75} />
                <span>{snapshot?.streakFreezes ?? 2} تجميد</span>
              </span>
            </div>

            {/* Bottom Row: Low-Energy Toggle */}
            <div className="border-t border-border-subtle pt-2 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-text-secondary">
                <BatteryLow className="size-3.5 text-amber-500 shrink-0" strokeWidth={1.75} />
                <span>يوم حد أدنى (طاقة منخفضة)</span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={lowEnergyMode}
                aria-label="تفعيل يوم الحد الأدنى للطاقة المنخفضة"
                onClick={handleToggleLowEnergy}
                className="min-h-11 flex items-center cursor-pointer"
              >
                <span
                  className={cn(
                    'relative inline-flex h-5.5 w-10 shrink-0 rounded-full border transition-colors',
                    lowEnergyMode
                      ? 'bg-space-primary border-space-primary'
                      : 'bg-bg-subtle border-border-default'
                  )}
                >
                  <span
                    className={cn(
                      'pointer-events-none inline-block size-4 rounded-full bg-bg-surface shadow-xs transition-transform my-auto',
                      lowEnergyMode ? '-translate-x-4.5' : '-translate-x-0.5'
                    )}
                  />
                </span>
              </button>
            </div>
          </section>

          {/* 1.25 Full-Width Compact Horizontal Consistency Heatmap Strip */}
          <section className="lg:col-span-12 rounded-2xl border border-border-default bg-bg-surface px-4 py-3.5 sm:px-5 shadow-[var(--shadow-card)] flex flex-col lg:flex-row lg:items-center gap-4 shrink-0">
            <div className="lg:w-52 shrink-0 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-text-primary">إيقاع الالتزام</span>
                <span className="font-mono tabular-nums text-[11px] font-bold text-space-text">
                  <NumberFlow value={heatmap30.activeDaysCount} locales="en-US" />
                  /30
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-bg-subtle overflow-hidden">
                <div
                  className="h-full rounded-full bg-space-primary transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.round((heatmap30.activeDaysCount / 30) * 100))}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] font-medium text-text-muted">
                <span>أقل</span>
                <div className="flex items-center gap-1" aria-hidden="true">
                  <span className="size-2.5 rounded-[2px] bg-bg-subtle border border-border-subtle" />
                  <span
                    className="size-2.5 rounded-[2px]"
                    style={{
                      backgroundColor: isDark
                        ? 'rgba(167, 139, 250, 0.42)'
                        : 'rgba(124, 58, 237, 0.36)',
                    }}
                  />
                  <span className="size-2.5 rounded-[2px] bg-space-primary" />
                </div>
                <span>أكثر</span>
              </div>
            </div>

            <div
              dir="ltr"
              className="flex-1 min-w-0 overflow-x-auto no-scrollbar flex items-center lg:justify-end py-0.5"
            >
              <ActivityCalendar
                data={heatmapStrip.days}
                maxLevel={2}
                colorScheme={isDark ? 'dark' : 'light'}
                theme={{
                  light: ['#f1f5f9', 'rgba(124, 58, 237, 0.36)', '#7c3aed'],
                  dark: ['#131c2e', 'rgba(167, 139, 250, 0.42)', '#a78bfa'],
                }}
                labels={{ months: ARABIC_MONTH_LABELS }}
                blockSize={13}
                blockMargin={4}
                blockRadius={3}
                showMonthLabels
                showTotalCount={false}
                showColorLegend={false}
                renderBlock={(block, activity) =>
                  React.cloneElement(
                    block,
                    {},
                    <title>
                      {`${activity.date} — ${
                        activity.level === 2
                          ? 'يوم كامل'
                          : activity.level === 1
                            ? 'يوم حد أدنى'
                            : 'بدون نشاط'
                      }`}
                    </title>
                  )
                }
              />
            </div>
          </section>

          {/* 1.25 Partner Pulse Social Motivation Card */}
          <PartnerPulseCard
            activePlans={enrichedPlans.map((e) => e.plan)}
            onStartQuickWarmup={() => setFocusOverlay({ open: true, minutes: 10 })}
          />

          {/* 1.3 Active Focus Plans (lg:col-span-12) with Warm Category Tints */}
          <section className="lg:col-span-12 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-text-primary">
                  تركيزي الآن
                </h2>
                <span className="font-mono tabular-nums text-xs font-bold text-text-muted">
                  ({enrichedPlans.length}/3)
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {snapshot?.demoExists ? (
                  <button
                    type="button"
                    onClick={() => setClearDemoOpen(true)}
                    className="min-h-11 px-3 rounded-xl border border-border-default bg-bg-surface hover:border-border-strong text-xs font-bold text-text-muted hover:text-text-primary inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Trash2 className="size-3.5 shrink-0" strokeWidth={1.75} />
                    <span>مسح التجريبي</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleLoadDemoData()}
                    className="min-h-11 px-3 rounded-xl border border-border-default bg-bg-surface hover:border-space-border text-xs font-bold text-text-secondary hover:text-text-primary inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Database className="size-3.5 shrink-0" strokeWidth={1.75} />
                    <span>تجربة ببيانات جاهزة</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsReviewOpen(true)}
                  className={cn(
                    'min-h-11 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                    isReviewSuggested
                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                      : 'border-border-default bg-bg-surface text-text-secondary hover:border-space-border'
                  )}
                >
                  <Sparkles className="size-3.5 shrink-0" strokeWidth={1.75} />
                  <span>مراجعة الأسبوع</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsPlanModalOpen(true)}
                  className="min-h-11 px-3.5 rounded-xl border border-border-default bg-bg-surface hover:border-space-border text-xs font-bold text-text-primary inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Plus className="size-3.5 shrink-0" strokeWidth={1.75} />
                  <span>خطة جديدة</span>
                </button>
              </div>
            </div>

            {/* Quiet Anti-Burnout WIP Banner */}
            <AnimatePresence>
              {showWipBanner && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="rounded-2xl border border-border-default bg-bg-surface px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <p className="text-xs leading-relaxed text-text-secondary">
                    لديك حالياً{' '}
                    <span className="font-mono tabular-nums font-bold text-text-primary">
                      {enrichedPlans.length}
                    </span>{' '}
                    خطط نشطة. الأنسب للاستمرار بدون ضغط هو{' '}
                    <span className="font-bold text-text-primary">3 خطط</span> فقط.
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => navigate('/plans/list')}
                      className="min-h-11 px-3.5 rounded-xl border border-border-default bg-bg-subtle hover:border-space-border text-xs font-bold text-text-primary cursor-pointer"
                    >
                      ترتيب الانتظار
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        snoozeWipBanner('plans', 48);
                        setWipSnoozed(true);
                      }}
                      className="min-h-11 px-3 rounded-xl text-xs font-bold text-text-muted hover:text-text-primary cursor-pointer"
                    >
                      تذكير لاحقاً
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {enrichedPlans.length > 0 && (
              <div className={cn('grid gap-4', activePlansGridCols)}>
                <AnimatePresence initial={false}>
                  {enrichedPlans.map((entry) => {
                    const { plan, progress, nextStep, etaLabel, partnerInitials } = entry;
                    const catTheme = PLAN_CATEGORY_THEME[plan.category];
                    const isFinancial = nextStep?.kind === 'financial';
                    const finMeta = isFinancial ? nextStep.meta : null;

                    return (
                      <motion.article
                        key={plan.id}
                        layout="position"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.98 }}
                        onClick={() => navigate(`/plans/roadmap/${plan.id}`)}
                        className="relative rounded-2xl border border-border-default bg-bg-surface overflow-hidden hover:border-space-border transition-colors cursor-pointer flex flex-col justify-between shadow-[var(--shadow-card)] shrink-0 min-w-0"
                      >
                        {/* Warm Category Top Accent Strip (h-1) */}
                        <div className={cn('h-1 w-full', catTheme.topBar)} />

                        <div className="p-4 sm:p-5 flex flex-col justify-between gap-4 flex-1">
                          {/* Header */}
                          <div className="flex items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className={cn(
                                  'size-9 rounded-xl flex items-center justify-center shrink-0',
                                  catTheme.iconBg
                                )}
                              >
                                <PlanCategoryIcon
                                  category={plan.category}
                                  className="size-5"
                                />
                              </div>
                              <div className="min-w-0">
                                <h3 className="text-sm sm:text-[15px] font-bold text-text-primary truncate">
                                  {plan.title}
                                </h3>
                                <span className={cn('text-[11px] font-semibold', catTheme.pillText)}>
                                  {CATEGORY_LABELS_AR[plan.category]}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {partnerInitials.length > 0 && (
                                <div className="flex -space-x-1.5 space-x-reverse">
                                  {partnerInitials.slice(0, 2).map((initial, idx) => (
                                    <span
                                      key={`${plan.id}-p-${idx}`}
                                      className="size-6 rounded-full ring-2 ring-bg-surface bg-bg-subtle text-text-secondary text-[10px] font-bold flex items-center justify-center"
                                    >
                                      {initial}
                                    </span>
                                  ))}
                                  {partnerInitials.length > 2 && (
                                    <span className="size-6 rounded-full ring-2 ring-bg-surface bg-bg-subtle text-text-muted text-[10px] font-mono tabular-nums font-bold flex items-center justify-center">
                                      +{partnerInitials.length - 2}
                                    </span>
                                  )}
                                </div>
                              )}

                              <button
                                type="button"
                                aria-label={`نقل ${plan.title} للانتظار`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleParkPlan(plan);
                                }}
                                className="size-8 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-subtle flex items-center justify-center cursor-pointer transition-colors"
                              >
                                <PauseCircle className="size-4" strokeWidth={1.75} />
                              </button>
                            </div>
                          </div>

                          {/* Progress + Predictive ETA OR Financial Variant */}
                          <div className="space-y-2.5">
                            <div className="flex items-center gap-2.5">
                              <div className="flex-1 h-1.5 rounded-full bg-bg-subtle overflow-hidden">
                                <motion.div
                                  className={cn('h-full rounded-full', catTheme.progressFill)}
                                  initial={false}
                                  animate={{ width: `${progress}%` }}
                                  transition={{ type: 'spring', stiffness: 180, damping: 24 }}
                                />
                              </div>
                              <NumberFlow
                                value={progress}
                                suffix="%"
                                locales="en-US"
                                className="font-mono tabular-nums text-xs font-bold text-text-primary shrink-0"
                              />
                            </div>

                            {isFinancial && finMeta ? (
                              <div
                                className="relative space-y-2"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="flex items-baseline gap-1.5">
                                  <NumberFlow
                                    value={finMeta.currentAmount}
                                    locales="en-US"
                                    className="font-mono tabular-nums text-sm font-black text-text-primary"
                                  />
                                  <span className="text-[11px] font-medium text-text-muted font-mono tabular-nums">
                                    / {finMeta.targetAmount.toLocaleString('en-US')} {finMeta.currency}
                                  </span>
                                </div>

                                <div className="relative">
                                  <AnimatePresence>
                                    {floatingDelta?.planId === plan.id && (
                                      <motion.span
                                        key={floatingDelta.key}
                                        initial={{ opacity: 1, y: 0, scale: 0.95 }}
                                        animate={{ opacity: 0, y: -28, scale: 1.08 }}
                                        exit={{ opacity: 0 }}
                                        transition={{ duration: 0.72, ease: 'easeOut' }}
                                        className="pointer-events-none absolute -top-6 right-2 text-xs font-black font-mono tabular-nums text-amber-600 dark:text-amber-400"
                                      >
                                        {floatingDelta.text}
                                      </motion.span>
                                    )}
                                  </AnimatePresence>

                                  {customAmountPlanId === plan.id ? (
                                    <div className="flex items-center gap-1.5">
                                      <input
                                        type="number"
                                        min={1}
                                        value={customAmountText}
                                        onChange={(e) => setCustomAmountText(e.target.value)}
                                        placeholder={finMeta.currency}
                                        autoFocus
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') {
                                            void handleFinancialIncrement(
                                              plan,
                                              Number(customAmountText)
                                            );
                                          }
                                          if (e.key === 'Escape') setCustomAmountPlanId(null);
                                        }}
                                        className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-bg-subtle border border-border-default text-xs font-mono tabular-nums text-text-primary focus:outline-none focus:border-amber-500"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleFinancialIncrement(
                                            plan,
                                            Number(customAmountText)
                                          )
                                        }
                                        className="h-8 px-3 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 text-xs font-bold cursor-pointer transition-colors"
                                      >
                                        إضافة
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => void handleFinancialIncrement(plan, 100)}
                                        className="bg-bg-subtle hover:bg-amber-500/15 hover:text-amber-700 dark:hover:text-amber-300 text-text-primary text-xs font-bold font-mono tabular-nums rounded-lg h-8 px-3 cursor-pointer transition-colors"
                                      >
                                        +100
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleFinancialIncrement(plan, 500)}
                                        className="bg-bg-subtle hover:bg-amber-500/15 hover:text-amber-700 dark:hover:text-amber-300 text-text-primary text-xs font-bold font-mono tabular-nums rounded-lg h-8 px-3 cursor-pointer transition-colors"
                                      >
                                        +500
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setCustomAmountPlanId(plan.id);
                                          setCustomAmountText('');
                                        }}
                                        className="bg-bg-subtle hover:bg-amber-500/15 hover:text-amber-700 dark:hover:text-amber-300 text-text-secondary text-xs font-bold rounded-lg h-8 px-3 cursor-pointer transition-colors"
                                      >
                                        + مبلغ
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <p className="text-[11px] font-medium text-text-muted leading-relaxed">
                                {etaLabel}
                              </p>
                            )}
                          </div>

                          {/* Hairline Footer */}
                          <div className="border-t border-border-subtle pt-3 flex items-center justify-between gap-2">
                            <span className="text-xs text-text-muted truncate flex-1">
                              {formatNextStepPreview(entry)}
                            </span>
                            <span className="text-xs font-bold text-space-text inline-flex items-center gap-1 shrink-0">
                              <span>فتح الخريطة</span>
                              <ArrowLeft className="size-3.5" strokeWidth={1.75} />
                            </span>
                          </div>
                        </div>
                      </motion.article>
                    );
                  })}
                </AnimatePresence>
              </div>
            )}
          </section>

          {/* Quiet Active Courses Strip */}
          {activeCourses.length > 0 && (
            <section className="lg:col-span-12 space-y-3 pt-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <GraduationCap
                    className="size-5 text-blue-500 shrink-0"
                    weight="duotone"
                  />
                  <h2 className="text-sm sm:text-base font-black text-text-primary">
                    دوراتي وكتبي الجارية
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/plans/learning')}
                  className="min-h-11 text-xs font-bold text-space-text hover:opacity-80 inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>عرض الكل ({activeCourses.length})</span>
                  <ArrowLeft className="size-3.5" strokeWidth={1.75} />
                </button>
              </div>

              <div
                className={cn(
                  'grid gap-4',
                  activeCourses.length === 1 ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'
                )}
              >
                {activeCourses.slice(0, 2).map((course) => {
                  const pct = Math.min(
                    100,
                    Math.round((course.completedUnits / Math.max(1, course.totalUnits)) * 100)
                  );
                  const unitAr = getUnitLabelAr(course.unitLabel);
                  const isBook = course.itemType === 'book' || course.unitLabel === 'page';

                  return (
                    <div
                      key={course.id}
                      className="rounded-2xl border border-border-default bg-bg-surface p-4 shadow-[var(--shadow-card)] flex flex-col gap-3 shrink-0"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[11px] font-medium text-text-muted block">
                            {SPACE_LABEL_MAP[course.spaceId] ?? course.spaceId} ·{' '}
                            <span className="font-mono tabular-nums">
                              {course.completedUnits}/{course.totalUnits}
                            </span>{' '}
                            {unitAr}
                          </span>
                          <h3 className="text-sm sm:text-[15px] font-bold text-text-primary truncate">
                            {course.title}
                          </h3>
                        </div>
                        <NumberFlow
                          value={pct}
                          suffix="%"
                          locales="en-US"
                          className="font-mono tabular-nums text-xs font-bold text-text-primary shrink-0"
                        />
                      </div>

                      <div className="h-1.5 rounded-full bg-bg-subtle overflow-hidden">
                        <motion.div
                          className="h-full rounded-full bg-blue-500"
                          initial={false}
                          animate={{ width: `${pct}%` }}
                          transition={{ type: 'spring', stiffness: 180, damping: 24 }}
                        />
                      </div>

                      <div className="border-t border-border-subtle pt-3 flex items-center justify-between gap-2">
                        <span className="text-xs text-text-muted truncate">
                          {isBook
                            ? `صفحة ${course.completedUnits} من ${course.totalUnits}`
                            : `القادم: ${unitAr} #${course.completedUnits + 1}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleQuickLogCourse(course)}
                          className="min-h-11 px-3.5 rounded-xl border border-border-default bg-bg-subtle hover:bg-blue-500/12 hover:border-blue-500/30 text-text-primary text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                        >
                          <Play className="size-3 shrink-0" strokeWidth={1.75} />
                          <span>{isBook ? '+10 ص' : `+1 ${unitAr}`}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Modals & Phase 2 Overlays */}
      <PlanModal
        isOpen={isPlanModalOpen}
        onClose={() => setIsPlanModalOpen(false)}
        onPlanSaved={() => void loadSnapshot().then((nextSnap) => setSnapshot(nextSnap))}
      />

      <WeeklyReviewOverlay open={isReviewOpen} onOpenChange={setIsReviewOpen} />

      <HeroFocusTimerOverlay
        open={focusOverlay.open}
        onOpenChange={(open) => setFocusOverlay((prev) => ({ ...prev, open }))}
        recommendation={heroRecommendation}
        durationMinutes={focusOverlay.minutes}
        todayStr={todayStr}
        onSessionCompleted={completeRecommendationStep}
      />

      <HeroProofLogOverlay
        open={proofOverlayOpen}
        onOpenChange={setProofOverlayOpen}
        recommendation={heroRecommendation}
        todayStr={todayStr}
        onProofSaved={completeRecommendationStep}
      />

      <RewardVaultOverlay
        open={isVaultOpen}
        onOpenChange={setIsVaultOpen}
        breakdown={rewardPoints}
        onVaultChanged={() => setClaimedPoints(getTotalClaimedRewardPoints())}
      />

      <DailyShutdownOverlay
        open={isShutdownOpen}
        onOpenChange={setIsShutdownOpen}
        todayStr={todayStr}
        whyAnchor={
          heroRecommendation?.whyAnchor ||
          'ثبات هادئ كل يوم يقربك من أهدافك بدون ضغط.'
        }
        rings={momentumRings}
        completedTodayCount={todayActivityCount}
        unfinishedTasks={unfinishedPlanTasksToday}
        activePlans={enrichedPlans.map((e) => ({ plan: e.plan, nextStep: e.nextStep }))}
        onShutdownComplete={() => void loadSnapshot().then((nextSnap) => setSnapshot(nextSnap))}
      />

      <ConfirmOverlay
        open={clearDemoOpen}
        tone="warning"
        title="مسح البيانات التجريبية؟"
        description="سيتم حذف الخطط والدورات والمهام التجريبية فقط دون المساس بأي بيانات حقيقية أضفتها."
        confirmLabel="مسح التجريبي"
        cancelLabel="إلغاء"
        onConfirm={() => void handleClearDemoData()}
        onCancel={() => setClearDemoOpen(false)}
      />
    </div>
  );
};
