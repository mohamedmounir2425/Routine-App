import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { liveQuery } from 'dexie';
import { AnimatePresence, motion } from 'framer-motion';
import NumberFlow from '@number-flow/react';
import { toast } from 'sonner';
import {
  ArrowLeft,
  BellOff,
  BookOpen,
  Check,
  Database,
  Gift,
  Plus,
  Sparkles,
  Timer,
  Trash2,
  Trophy,
  Wallet,
} from 'lucide-react';
import { db } from '../../db/database';
import type {
  GoalCheckin,
  GoalPlan,
  GoalTarget,
  LearningItem,
  LifeProject,
  LifeTask,
  PlanMilestone,
} from '../../types';
import {
  calculatePlanProgress,
  createPlan,
  getPlanNextStep,
  toggleMilestoneCompletion,
  type PlanNextStep,
} from '../../db/goalPlanQueries';
import {
  computePlanActivityStatus,
  resolvePlanSpaces,
  type PlanActivityStatus,
  type PlanSpaceKey,
} from '../../db/goalCrossSpaceBridge';
import {
  incrementGoalTargetValue,
  saveGoalCheckin,
  upsertPlanCurrencyTarget,
} from '../../db/goalTargetsQueries';
import { listWishlistItemsForRewards } from '../../db/financeBridge';
import { logLearningProgress, setLearningCompletedUnits } from '../../db/learningQueries';
import { getUnitLabelAr } from '../../db/learningPacingStore';
import { toggleTaskCompletion } from '../../db/taskQueries';
import {
  PLAN_META_CHANGED_EVENT,
  getTotalClaimedRewardPoints,
  isLowEnergyModeToday,
  isPlanNudgeSnoozed,
  loadPlanProofLogs,
  loadPlanRewards,
  snoozePlanNudge,
  type PlanRewardItem,
} from '../../db/planMetaStore';
import {
  clearPlansDemoData,
  hasPlansDemoData,
  seedPlansDemoData,
} from '../../db/plansDemoData';
import { ConfirmOverlay } from '../../components/ui/ResponsiveOverlay';
import { getLocalDateString } from '../../utils/dateUtils';
import { celebrateCalmly } from '../../utils/celebrate';
import { sounds } from '../../utils/audio';
import { cn } from '../../lib/utils';
import { PlanModal } from './list/PlanModal';
import { WeeklyReviewOverlay } from './components/WeeklyReviewOverlay';
import { PlanCategoryIcon } from './components/PlanCategoryIcon';
import { DailyShutdownOverlay } from './components/DailyShutdownOverlay';
import { ProofOfWorkSheet, type ProofOfWorkTarget } from './roadmap/ProofOfWorkSheet';
import { PartnerPulseCard } from './sharing/PartnerPulseCard';
import { usePlansPrefs } from './plansPrefs';
import { PLAN_CATEGORY_THEME } from './planCategoryTheme';
import { PLAN_SPACE_META, mergeCheckinsIntoProofLogs } from './planSpaceMeta';
import { computeRewardPoints, type RewardPointsBreakdown } from './planCockpitEngine';

interface HomePlanCardData {
  plan: GoalPlan;
  progress: number;
  nextStep: PlanNextStep;
  activity: PlanActivityStatus;
  primarySpace: PlanSpaceKey;
  linkedSpaces: PlanSpaceKey[];
  nextStepLabel: string;
}

interface MotivationTargetPreview {
  title: string;
  isWishlist: boolean;
  isUnlocked: boolean;
  remainingPoints: number;
  progressPct: number;
  subtitle: string;
}

interface HomeSnapshot {
  cards: HomePlanCardData[];
  rewardPoints: RewardPointsBreakdown;
  motivation: MotivationTargetPreview | null;
  unfinishedPlanTasks: LifeTask[];
  demoExists: boolean;
}

function formatNextStepShort(nextStep: PlanNextStep): string {
  if (!nextStep) return 'تحديث حالة الخطة أو إضافة خطوة جديدة';
  if (nextStep.kind === 'milestone') return nextStep.milestone.title;
  if (nextStep.kind === 'task') return nextStep.task.title;
  if (nextStep.kind === 'learning') {
    return `${nextStep.item.title} (${getUnitLabelAr(nextStep.item.unitLabel)} #${nextStep.item.completedUnits + 1})`;
  }
  return `دعم مالي: ${Math.round(nextStep.meta.currentAmount).toLocaleString('en-US')} / ${Math.round(nextStep.meta.targetAmount).toLocaleString('en-US')} ${nextStep.meta.currency}`;
}

export const PlansOverview: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const todayStr = useMemo(() => getLocalDateString(), []);
  const [prefs] = usePlansPrefs();

  const [snap, setSnap] = useState<HomeSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [metaVersion, setMetaVersion] = useState(0);
  const [lowEnergyMode, setLowEnergyMode] = useState<boolean>(() => isLowEnergyModeToday(todayStr));

  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [isShutdownOpen, setIsShutdownOpen] = useState(false);
  const [clearDemoOpen, setClearDemoOpen] = useState(false);
  const [focusOverlay, setFocusOverlay] = useState<{
    open: boolean;
    target: ProofOfWorkTarget | null;
    mode: 'focus' | 'log';
    minutes: number;
    autoStart: boolean;
  }>({
    open: false,
    target: null,
    mode: 'focus',
    minutes: 10,
    autoStart: true,
  });

  const loadSnapshot = useCallback(async (): Promise<HomeSnapshot> => {
    const [
      plans,
      goalTargets,
      goalCheckins,
      milestones,
      tasks,
      learningItems,
      learningLogs,
      projects,
      _vaults,
      wishlist,
      demoExists,
    ] = await Promise.all([
      db.plans.toArray(),
      db.goalTargets.toArray(),
      db.goalCheckins.toArray(),
      db.planMilestones.toArray(),
      db.tasks.toArray(),
      db.learningItems.toArray(),
      db.learningLogs.toArray(),
      db.projects.toArray(),
      db.financeVaults.toArray(),
      listWishlistItemsForRewards(),
      hasPlansDemoData(),
    ]);
    void _vaults;

    const projectsById = new Map<string, LifeProject>(projects.map((p) => [p.id, p]));
    const activePlans = plans
      .filter((p) => p.status === 'active' && !p.isArchived)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    const cards: HomePlanCardData[] = await Promise.all(
      activePlans.map(async (plan) => {
        const [progress, nextStep] = await Promise.all([
          calculatePlanProgress(plan.id),
          getPlanNextStep(plan.id),
        ]);
        const planTargets: GoalTarget[] = goalTargets.filter((t) => t.planId === plan.id);
        const planTasks: LifeTask[] = tasks.filter((t) => t.planId === plan.id);
        const planMilestones: PlanMilestone[] = milestones.filter((m) => m.planId === plan.id);
        const planCheckins: GoalCheckin[] = goalCheckins.filter((c) => c.planId === plan.id);
        const planCourses: LearningItem[] = learningItems.filter(
          (l) => l.goalPlanId === plan.id && l.status !== 'archived'
        );
        const linkedLearningIds = Array.from(
          new Set([
            ...planCourses.map((l) => l.id),
            ...planTargets
              .filter((t) => t.kind === 'linked_learning' && Boolean(t.linkedLearningId))
              .map((t) => t.linkedLearningId as string),
          ])
        );

        const activity = computePlanActivityStatus({
          plan,
          milestones: planMilestones,
          tasks: planTasks,
          checkins: planCheckins,
          linkedLearningIds,
          learningLogs,
          todayStr,
        });

        const { primarySpace, linkedSpaces } = resolvePlanSpaces({
          plan,
          targets: planTargets,
          tasks: planTasks,
          projectsById,
        });

        return {
          plan,
          progress,
          nextStep,
          activity,
          primarySpace,
          linkedSpaces,
          nextStepLabel: formatNextStepShort(nextStep),
        };
      })
    );

    const proofLogs = mergeCheckinsIntoProofLogs(goalCheckins, loadPlanProofLogs());
    const rewardPoints = computeRewardPoints({
      milestones,
      tasks,
      learningLogs,
      proofLogs,
      claimedPoints: getTotalClaimedRewardPoints(),
    });

    const rewards: PlanRewardItem[] = loadPlanRewards();
    const rewardById = new Map(rewards.map((r) => [r.id, r]));

    // Pick nearest motivation target: prioritize active finance wishlist items linked to reward/plan, then unclaimed point rewards
    let motivation: MotivationTargetPreview | null = null;
    const activeWishlist = wishlist.filter((w) => w.status !== 'bought');
    const unlockedWish = activeWishlist.find((w) => w.rewardUnlocked);
    if (unlockedWish) {
      motivation = {
        title: unlockedWish.title,
        isWishlist: true,
        isUnlocked: true,
        remainingPoints: 0,
        progressPct: 100,
        subtitle: 'مفتوحة ومستحقة من قائمة أمنيات الماليات!',
      };
    } else {
      const linkedWish = activeWishlist.find((w) => w.linkedRewardId && rewardById.has(w.linkedRewardId));
      if (linkedWish && linkedWish.linkedRewardId) {
        const linkedRw = rewardById.get(linkedWish.linkedRewardId)!;
        const remaining = Math.max(0, linkedRw.costPoints - rewardPoints.total);
        const pct = Math.min(100, Math.round((rewardPoints.total / Math.max(1, linkedRw.costPoints)) * 100));
        motivation = {
          title: linkedWish.title,
          isWishlist: true,
          isUnlocked: remaining === 0,
          remainingPoints: remaining,
          progressPct: pct,
          subtitle:
            remaining === 0
              ? 'وصلت للنقاط — افتح الخزنة واستلم مكافأتك!'
              : `فاضلك ${remaining.toLocaleString('en-US')} نقطة وتفتح أمنيتك`,
        };
      } else {
        const unclaimedRewards = rewards
          .filter((r) => !r.claimedAt)
          .sort((a, b) => a.costPoints - b.costPoints);
        const nearest = unclaimedRewards[0];
        if (nearest) {
          const remaining = Math.max(0, nearest.costPoints - rewardPoints.total);
          const pct = Math.min(100, Math.round((rewardPoints.total / Math.max(1, nearest.costPoints)) * 100));
          motivation = {
            title: nearest.title,
            isWishlist: false,
            isUnlocked: remaining === 0,
            remainingPoints: remaining,
            progressPct: pct,
            subtitle:
              remaining === 0
                ? 'جاهزة للاستلام الآن!'
                : `فاضلك ${remaining.toLocaleString('en-US')} نقطة وتفتح المكافأة`,
          };
        }
      }
    }

    const unfinishedPlanTasks = tasks.filter(
      (t) =>
        !t.isCompleted &&
        !t.isRecurring &&
        !t.isSomeday &&
        (Boolean(t.planId) || t.spaceId === 'plans') &&
        (!t.dueDate || t.dueDate <= todayStr)
    );

    return {
      cards,
      rewardPoints,
      motivation,
      unfinishedPlanTasks,
      demoExists,
    };
  }, [todayStr]);

  useEffect(() => {
    const sub = liveQuery(() => loadSnapshot()).subscribe({
      next: (nextSnap) => {
        setSnap(nextSnap);
        setLoading(false);
      },
      error: (err) => {
        console.error('Failed to load plans home:', err);
        setLoading(false);
      },
    });
    return () => sub.unsubscribe();
  }, [loadSnapshot, metaVersion]);

  useEffect(() => {
    const onMeta = () => {
      setLowEnergyMode(isLowEnergyModeToday(getLocalDateString()));
      setMetaVersion((v) => v + 1);
    };
    window.addEventListener(PLAN_META_CHANGED_EVENT, onMeta);
    window.addEventListener('storage', onMeta);
    return () => {
      window.removeEventListener(PLAN_META_CHANGED_EVENT, onMeta);
      window.removeEventListener('storage', onMeta);
    };
  }, [todayStr]);

  useEffect(() => {
    const action = searchParams.get('action');
    if (!action) return;
    if (action === 'vault') {
      navigate('/plans/rewards', { replace: true });
      return;
    }
    if (action === 'shutdown') setIsShutdownOpen(true);
    else if (action === 'review') setIsReviewOpen(true);
    setSearchParams(
      (curr) => {
        const next = new URLSearchParams(curr);
        next.delete('action');
        return next;
      },
      { replace: true }
    );
  }, [searchParams, setSearchParams, navigate]);

  useEffect(() => {
    const openVault = () => navigate('/plans/rewards');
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
  }, [navigate]);

  // Smart Drift Prompt: pick the most-idle active plan that isn't snoozed
  const driftCard = useMemo(() => {
    if (!snap) return null;
    const idle = snap.cards
      .filter((c) => c.activity.isIdle && !isPlanNudgeSnoozed(c.plan.id))
      .sort((a, b) => b.activity.idleDays - a.activity.idleDays);
    return idle[0] ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap, metaVersion]);

  const spotlightCard = useMemo(() => {
    if (!snap || snap.cards.length === 0) return null;
    return driftCard ?? snap.cards[0];
  }, [snap, driftCard]);

  const handleCompleteNextStep = async (card: HomePlanCardData, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const { plan, nextStep } = card;

    if (nextStep?.kind === 'task') {
      await toggleTaskCompletion(nextStep.task.id, todayStr);
      celebrateCalmly('milestone');
      sounds.playGoChime();
      toast.success(`أنجزت «${nextStep.task.title}» (+15 نقطة)`, {
        action: {
          label: 'تراجع',
          onClick: () => {
            void toggleTaskCompletion(nextStep.task.id, todayStr).then(() =>
              setMetaVersion((v) => v + 1)
            );
          },
        },
      });
    } else if (nextStep?.kind === 'milestone') {
      await toggleMilestoneCompletion(nextStep.milestone.id);
      celebrateCalmly('milestone');
      sounds.playGoChime();
      toast.success(`أتممت محطة «${nextStep.milestone.title}» (+40 نقطة)`, {
        action: {
          label: 'تراجع',
          onClick: () => {
            void toggleMilestoneCompletion(nextStep.milestone.id).then(() =>
              setMetaVersion((v) => v + 1)
            );
          },
        },
      });
    } else if (nextStep?.kind === 'learning') {
      const prevUnits = nextStep.item.completedUnits;
      const step =
        nextStep.item.itemType === 'book' || nextStep.item.unitLabel === 'page'
          ? Math.max(5, Math.min(10, nextStep.item.targetDailyUnits || 10))
          : 1;
      await logLearningProgress({
        learningItemId: nextStep.item.id,
        unitsCompleted: step,
        logDate: todayStr,
      });
      celebrateCalmly('milestone');
      toast.success(`+${step} ${getUnitLabelAr(nextStep.item.unitLabel)} في «${nextStep.item.title}»`, {
        action: {
          label: 'تراجع',
          onClick: () => {
            void setLearningCompletedUnits({
              learningItemId: nextStep.item.id,
              completedUnits: prevUnits,
              logDate: todayStr,
            }).then(() => setMetaVersion((v) => v + 1));
          },
        },
      });
    } else if (nextStep?.kind === 'financial') {
      const targets = await db.goalTargets.where('planId').equals(plan.id).toArray();
      const currencyTarget = targets.find((t) => t.kind === 'currency');
      if (currencyTarget) {
        await incrementGoalTargetValue(currencyTarget.id, 100);
      }
      await saveGoalCheckin({
        planId: plan.id,
        logDate: todayStr,
        kind: 'proof',
        stepTitle: plan.title,
        note: 'دفعة سريعة (+100) من الرئيسية',
        pointsAwarded: 15,
      });
      celebrateCalmly('milestone');
      toast.success(`تم تسجيل دفعة +100 في «${plan.title}»`, {
        action: currencyTarget
          ? {
              label: 'تراجع',
              onClick: () => {
                void incrementGoalTargetValue(currencyTarget.id, -100).then(() =>
                  setMetaVersion((v) => v + 1)
                );
              },
            }
          : undefined,
      });
    } else {
      await saveGoalCheckin({
        planId: plan.id,
        logDate: todayStr,
        kind: 'proof',
        stepTitle: plan.title,
        note: 'تقدم سريع مسجّل من الرئيسية',
        pointsAwarded: 15,
      });
      toast.success(`تم تسجيل تقدمك اليوم في «${plan.title}» (+15 نقطة)`);
    }

    setMetaVersion((v) => v + 1);
  };

  const handleOpenFocus = (card: HomePlanCardData, minutes: number, mode: 'focus' | 'log' = 'focus') => {
    const ns = card.nextStep;
    setFocusOverlay({
      open: true,
      mode,
      minutes,
      autoStart: mode === 'focus',
      target: {
        plan: card.plan,
        title: ns ? formatNextStepShort(ns) : card.plan.title,
        milestone: ns?.kind === 'milestone' ? ns.milestone : undefined,
        task: ns?.kind === 'task' ? ns.task : undefined,
        course: ns?.kind === 'learning' ? ns.item : undefined,
      },
    });
  };

  const handleSnoozeDrift = (plan: GoalPlan) => {
    snoozePlanNudge(plan.id, 2);
    toast('تمام — سنذكّرك بهذه الخطة بعد يومين');
    setMetaVersion((v) => v + 1);
  };

  const handleQuickStartPreset = async (preset: 'baqarah' | 'dotnet' | 'bike') => {
    if (preset === 'baqarah') {
      await createPlan(
        {
          title: 'حفظ وتدبر سورة البقرة',
          category: 'faith',
          horizon: 'quarter',
          cycleLabel: 'الربع الحالي',
          startDate: todayStr,
          status: 'active',
        },
        [
          { title: 'الجزء الأول (آية 1 إلى 141)', order: 1 },
          { title: 'الجزء الثاني (آية 142 إلى 252)', order: 2 },
        ]
      );
    } else if (preset === 'dotnet') {
      await createPlan(
        {
          title: 'مسار .NET Full-Stack',
          category: 'career',
          horizon: 'quarter',
          cycleLabel: 'الربع الحالي',
          startDate: todayStr,
          status: 'active',
        },
        [
          { title: 'أساسيات Web API و Routing', order: 1 },
          { title: 'الربط مع Database عبر EF Core', order: 2 },
        ]
      );
    } else {
      const created = await createPlan({
        title: 'ادخار لشراء عجلة',
        category: 'finance',
        horizon: 'quarter',
        cycleLabel: 'الربع الحالي',
        startDate: todayStr,
        status: 'active',
      });
      await upsertPlanCurrencyTarget(created.id, {
        title: 'رصيد الادخار',
        targetAmount: 5000,
        currentAmount: 0,
        currency: 'ج.م',
      });
    }
    toast.success('تم تفعيل الخطة في الرئيسية');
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

  return (
    <div dir="rtl" className="w-full space-y-6 pb-20 text-right font-['Tajawal']">
      {loading ? (
        <div className="space-y-5">
          <div className="h-44 rounded-3xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] animate-pulse" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="h-40 rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] animate-pulse" />
            <div className="h-40 rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] animate-pulse" />
          </div>
          <div className="h-24 rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] animate-pulse" />
        </div>
      ) : (
        <>
          {/* ================= SECTION 1: SMART FOCUS & DRIFT PROMPT ================= */}
          {spotlightCard ? (
            <section
              className={cn(
                'rounded-3xl border p-5 sm:p-7 shadow-[var(--pl-shadow-card)] space-y-4 transition-colors',
                driftCard
                  ? 'border-amber-500/35 bg-amber-500/[0.04] dark:bg-amber-500/[0.06]'
                  : 'border-[var(--pl-border)] bg-[var(--pl-bg-surface)]'
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-black',
                      driftCard
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'bg-[var(--pl-accent-soft)] text-[var(--pl-accent)]'
                    )}
                  >
                    <Sparkles className="size-3.5 shrink-0" />
                    <span>
                      {driftCard
                        ? `متابعة ذكية · ${driftCard.activity.label}`
                        : 'أهم خطوة دلوقتي'}
                    </span>
                  </span>
                  <span
                    className={cn(
                      'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold',
                      PLAN_SPACE_META[spotlightCard.primarySpace].badgeClass
                    )}
                  >
                    {PLAN_SPACE_META[spotlightCard.primarySpace].label}
                  </span>
                </div>

                {lowEnergyMode && (
                  <span className="rounded-full bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                    وضع الحد الأدنى
                  </span>
                )}
              </div>

              <div className="space-y-1.5">
                <h2 className="text-lg sm:text-2xl font-black leading-snug text-[var(--pl-text-primary)] m-0">
                  {driftCard
                    ? `بقالك ${driftCard.activity.idleDays} أيام ما اشتغلتش على «${driftCard.plan.title}» — نعلّم خطوة سريعة دلوقتي؟`
                    : spotlightCard.nextStepLabel}
                </h2>
                <p className="text-xs sm:text-sm text-[var(--pl-text-muted)] m-0 leading-relaxed max-w-2xl">
                  {driftCard
                    ? `الخطوة الجاهزة: ${driftCard.nextStepLabel}`
                    : spotlightCard.plan.whyStatement || `ضمن خطة «${spotlightCard.plan.title}»`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => void handleCompleteNextStep(spotlightCard)}
                  className="min-h-11 px-5 rounded-xl bg-[var(--pl-accent)] hover:bg-[var(--pl-accent-hover)] text-[var(--pl-accent-fg)] text-xs sm:text-sm font-black inline-flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <Check className="size-4 stroke-[2.75]" />
                  <span>أنجزت خطوة</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleOpenFocus(
                      spotlightCard,
                      driftCard ? 10 : lowEnergyMode ? 10 : 25,
                      'focus'
                    )
                  }
                  className="min-h-11 px-4 rounded-xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] hover:border-[var(--pl-accent-border)] text-[var(--pl-text-primary)] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Timer className="size-4 shrink-0" />
                  <span>ابدأ {driftCard ? '10 د' : lowEnergyMode ? '10 د' : '25 د'}</span>
                </button>

                {driftCard ? (
                  <button
                    type="button"
                    onClick={() => handleSnoozeDrift(driftCard.plan)}
                    className="min-h-11 px-3.5 rounded-xl text-xs font-bold text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)] hover:bg-[var(--pl-bg-subtle)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <BellOff className="size-3.5" />
                    <span>تذكير بعد يومين</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigate(`/plans/roadmap/${spotlightCard.plan.id}`)}
                    className="min-h-11 px-3.5 rounded-xl text-xs font-bold text-[var(--pl-accent)] hover:bg-[var(--pl-accent-soft)] inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <span>فتح الخطة</span>
                    <ArrowLeft className="size-3.5" />
                  </button>
                )}
              </div>
            </section>
          ) : (
            <section className="rounded-3xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] p-6 sm:p-8 shadow-[var(--pl-shadow-card)] space-y-4">
              <div className="space-y-1">
                <h2 className="text-xl font-black text-[var(--pl-text-primary)] m-0">
                  ابدأ بخطة واحدة واضحة
                </h2>
                <p className="text-sm text-[var(--pl-text-muted)] m-0 max-w-xl">
                  دي البوصلة اللي بتجمع أهداف العمل والمنزل والعبادات والصحة والماليات في مكان واحد هادئ.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsPlanModalOpen(true)}
                  className="min-h-11 px-5 rounded-xl bg-[var(--pl-accent)] text-[var(--pl-accent-fg)] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="size-4" />
                  <span>خطة جديدة</span>
                </button>
                {prefs.showDemoTools && (
                  <button
                    type="button"
                    onClick={() => void handleLoadDemoData()}
                    className="min-h-11 px-4 rounded-xl border border-[var(--pl-border)] bg-[var(--pl-bg-subtle)] text-xs font-bold text-[var(--pl-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Database className="size-4" />
                    <span>بيانات تجريبية</span>
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2 border-t border-[var(--pl-border)] pt-3">
                <button
                  type="button"
                  onClick={() => void handleQuickStartPreset('baqarah')}
                  className="min-h-9 px-3 rounded-xl border border-[var(--pl-border)] bg-[var(--pl-bg-subtle)] text-xs font-bold text-[var(--pl-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <BookOpen className="size-3.5 text-emerald-500" />
                  <span>حفظ سورة البقرة</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleQuickStartPreset('dotnet')}
                  className="min-h-9 px-3 rounded-xl border border-[var(--pl-border)] bg-[var(--pl-bg-subtle)] text-xs font-bold text-[var(--pl-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <PlanCategoryIcon category="career" className="size-3.5 text-blue-500" />
                  <span>مسار .NET Full-Stack</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleQuickStartPreset('bike')}
                  className="min-h-9 px-3 rounded-xl border border-[var(--pl-border)] bg-[var(--pl-bg-subtle)] text-xs font-bold text-[var(--pl-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Wallet className="size-3.5 text-amber-500" />
                  <span>ادخار لشراء عجلة</span>
                </button>
              </div>
            </section>
          )}

          {/* ================= SECTION 2: CLEAN 5-ELEMENT ACTIVE PLANS ================= */}
          {(snap?.cards.length ?? 0) > 0 && (
            <section className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-base sm:text-lg font-black text-[var(--pl-text-primary)] m-0">
                    خططي النشطة
                  </h2>
                  <span className="font-mono tabular-nums text-xs font-bold text-[var(--pl-text-muted)]">
                    ({snap!.cards.length})
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {prefs.showDemoTools &&
                    (snap?.demoExists ? (
                      <button
                        type="button"
                        onClick={() => setClearDemoOpen(true)}
                        className="min-h-9 px-3 rounded-xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] text-xs font-bold text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="size-3.5" />
                        <span>مسح التجريبي</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleLoadDemoData()}
                        className="min-h-9 px-3 rounded-xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] text-xs font-bold text-[var(--pl-text-secondary)] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Database className="size-3.5" />
                        <span>بيانات جاهزة</span>
                      </button>
                    ))}
                  <button
                    type="button"
                    onClick={() => navigate('/plans/list')}
                    className="min-h-9 px-2.5 text-xs font-bold text-[var(--pl-accent)] hover:opacity-80 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>كل الخطط</span>
                    <ArrowLeft className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPlanModalOpen(true)}
                    className="min-h-9 px-3.5 rounded-xl bg-[var(--pl-bg-surface)] border border-[var(--pl-border)] hover:border-[var(--pl-accent-border)] text-xs font-black text-[var(--pl-text-primary)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="size-3.5" />
                    <span>جديدة</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <AnimatePresence initial={false}>
                  {snap!.cards.map((card) => {
                    const catTheme = PLAN_CATEGORY_THEME[card.plan.category];
                    const primaryMeta = PLAN_SPACE_META[card.primarySpace];
                    const isYear = card.plan.horizon === 'year';

                    return (
                      <motion.article
                        key={card.plan.id}
                        layout="position"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.98 }}
                        onClick={() => navigate(`/plans/roadmap/${card.plan.id}`)}
                        className="group rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] overflow-hidden hover:border-[var(--pl-accent-border)] transition-colors cursor-pointer shadow-[var(--pl-shadow-card)] flex flex-col justify-between"
                      >
                        <div className={cn('h-1 w-full', catTheme.topBar)} />

                        <div className="p-4 sm:p-5 space-y-4">
                          {/* Element 1 & 2: Space Badge + Title + Activity Badge */}
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="min-w-0 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={cn(
                                    'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-bold',
                                    primaryMeta.badgeClass
                                  )}
                                >
                                  <span className={cn('size-1.5 rounded-full', primaryMeta.dotClass)} />
                                  {primaryMeta.label}
                                </span>
                                {isYear && (
                                  <span className="rounded-md bg-[var(--pl-bg-subtle)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--pl-text-muted)]">
                                    سنوية
                                  </span>
                                )}
                              </div>
                              <h3 className="text-sm sm:text-base font-black text-[var(--pl-text-primary)] leading-snug m-0 group-hover:text-[var(--pl-accent)] transition-colors">
                                {card.plan.title}
                              </h3>
                            </div>

                            <span
                              className={cn(
                                'shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-bold whitespace-nowrap',
                                card.activity.isIdle
                                  ? 'bg-amber-500/14 text-amber-700 dark:text-amber-300'
                                  : card.activity.idleDays === 0
                                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-[var(--pl-bg-subtle)] text-[var(--pl-text-muted)]'
                              )}
                            >
                              {card.activity.label}
                            </span>
                          </div>

                          {/* Element 3: Smooth Progress Bar + % */}
                          <div className="flex items-center gap-3">
                            <div className="flex-1 h-2 rounded-full bg-[var(--pl-bg-subtle)] overflow-hidden">
                              <motion.div
                                className={cn('h-full rounded-full', catTheme.progressFill)}
                                initial={false}
                                animate={{ width: `${card.progress}%` }}
                                transition={{ type: 'spring', stiffness: 180, damping: 24 }}
                              />
                            </div>
                            <NumberFlow
                              value={card.progress}
                              suffix="%"
                              locales="en-US"
                              className="font-mono tabular-nums text-xs font-black text-[var(--pl-text-primary)] shrink-0"
                            />
                          </div>

                          {/* Element 4: One-line Next Step with 1-tap Check */}
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="flex items-center justify-between gap-2.5 border-t border-[var(--pl-border)] pt-3"
                          >
                            <div className="min-w-0 flex-1">
                              <span className="block text-[10px] font-bold text-[var(--pl-text-muted)]">
                                الخطوة القادمة
                              </span>
                              <span className="block text-xs font-bold text-[var(--pl-text-secondary)] truncate">
                                {card.nextStepLabel}
                              </span>
                            </div>

                            <button
                              type="button"
                              aria-label={`تعليم خطوة «${card.nextStepLabel}» كمكتملة`}
                              title="علّم الخطوة ✓"
                              onClick={(e) => void handleCompleteNextStep(card, e)}
                              className="min-h-9 min-w-9 px-2.5 rounded-xl border border-[var(--pl-border)] bg-[var(--pl-bg-subtle)] hover:border-[var(--pl-on-track)] hover:bg-[var(--pl-on-track-soft)] hover:text-[var(--pl-on-track)] text-[var(--pl-text-secondary)] text-xs font-bold inline-flex items-center justify-center gap-1 shrink-0 cursor-pointer transition-colors"
                            >
                              <Check className="size-4 stroke-[2.5]" />
                            </button>
                          </div>
                        </div>
                      </motion.article>
                    );
                  })}
                </AnimatePresence>
              </div>
            </section>
          )}

          {/* Partner Pulse (only renders when shared goals exist) */}
          <PartnerPulseCard
            activePlans={(snap?.cards ?? []).map((c) => c.plan)}
            onStartQuickWarmup={() => {
              if (spotlightCard) handleOpenFocus(spotlightCard, 10, 'focus');
            }}
          />

          {/* ================= SECTION 3: REWARDS & FINANCE WISHLIST MOTIVATION STRIP ================= */}
          {prefs.showRewardVault && snap && (
            <section>
              <button
                type="button"
                onClick={() => navigate('/plans/rewards')}
                className="w-full text-right rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] hover:border-amber-500/40 p-4 sm:p-5 shadow-[var(--pl-shadow-card)] transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center gap-4"
              >
                <div className="flex items-center gap-3 shrink-0">
                  <div className="size-11 rounded-2xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    {snap.motivation?.isUnlocked ? (
                      <Gift className="size-5.5" />
                    ) : (
                      <Trophy className="size-5.5" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-baseline gap-1.5">
                      <NumberFlow
                        value={snap.rewardPoints.total}
                        locales="en-US"
                        className="font-mono tabular-nums text-xl font-black text-[var(--pl-text-primary)] leading-none"
                      />
                      <span className="text-xs font-bold text-[var(--pl-text-muted)]">نقطة متاحة</span>
                    </div>
                    <span className="text-[11px] font-medium text-[var(--pl-text-muted)]">
                      خزنة المكافآت وأمنيات الماليات
                    </span>
                  </div>
                </div>

                {snap.motivation ? (
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[var(--pl-text-primary)] truncate">
                        {snap.motivation.isWishlist ? 'أمنية: ' : 'مكافأة: '}
                        {snap.motivation.title}
                      </span>
                      <span
                        className={cn(
                          'text-[11px] font-bold shrink-0',
                          snap.motivation.isUnlocked
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[var(--pl-text-muted)]'
                        )}
                      >
                        {snap.motivation.subtitle}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--pl-bg-subtle)] overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-500',
                          snap.motivation.isUnlocked ? 'bg-emerald-500' : 'bg-amber-500'
                        )}
                        style={{ width: `${snap.motivation.progressPct}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 text-xs text-[var(--pl-text-muted)]">
                    اربط أمنياتك من الماليات بأهدافك لتفتح تلقائياً عند الإنجاز.
                  </div>
                )}

                <span className="inline-flex items-center gap-1 text-xs font-black text-[var(--pl-accent)] shrink-0 self-end sm:self-center">
                  <span>فتح الخزنة</span>
                  <ArrowLeft className="size-4" />
                </span>
              </button>
            </section>
          )}
        </>
      )}

      {/* Modals & Overlays */}
      <PlanModal
        isOpen={isPlanModalOpen}
        onClose={() => setIsPlanModalOpen(false)}
        onPlanSaved={() => setMetaVersion((v) => v + 1)}
      />

      <WeeklyReviewOverlay open={isReviewOpen} onOpenChange={setIsReviewOpen} />

      <ProofOfWorkSheet
        open={focusOverlay.open}
        onOpenChange={(open) => setFocusOverlay((prev) => ({ ...prev, open }))}
        target={focusOverlay.target}
        lowEnergyMode={lowEnergyMode}
        todayStr={todayStr}
        initialMode={focusOverlay.mode}
        initialMinutes={focusOverlay.minutes}
        autoStart={focusOverlay.autoStart}
        onCompleted={() => setMetaVersion((v) => v + 1)}
      />

      <DailyShutdownOverlay
        open={isShutdownOpen}
        onOpenChange={setIsShutdownOpen}
        todayStr={todayStr}
        whyAnchor={
          spotlightCard?.plan.whyStatement ||
          'ثبات هادئ كل يوم يقربك من أهدافك بدون ضغط.'
        }
        unfinishedTasks={snap?.unfinishedPlanTasks ?? []}
        activePlans={(snap?.cards ?? []).map((c) => ({ plan: c.plan, nextStep: c.nextStep }))}
        onShutdownComplete={() => setMetaVersion((v) => v + 1)}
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
