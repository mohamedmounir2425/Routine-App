import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { liveQuery } from 'dexie';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Check,
  GraduationCap,
  PauseCircle,
  Play,
  Plus,
  Sparkles,
  Target,
  Wallet,
} from 'lucide-react';
import { db } from '../../db/database';
import { SpaceShell } from '../../components/layout/SpaceShell';
import type { GoalPlan, LearningItem, PlanCategory } from '../../types';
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
  incrementPlanFinancialAmount,
  isWipBannerSnoozed,
  savePlanFinancialMeta,
  snoozeWipBanner,
} from '../../db/planMetaStore';
import { getLocalDateString } from '../../utils/dateUtils';
import { celebrateCalmly } from '../../utils/celebrate';
import { cn } from '../../lib/utils';
import { PlanModal } from './list/PlanModal';
import { WeeklyReviewOverlay } from './components/WeeklyReviewOverlay';

const CATEGORY_ICONS: Record<PlanCategory, string> = {
  career: '💼',
  faith: '🕌',
  health: '🏋️',
  finance: '💰',
  personal: '🌱',
};

const SPACE_LABEL_MAP: Record<string, string> = {
  worship: 'العبادات',
  work: 'العمل والتعلم',
  personal: 'شخصي',
  plans: 'الخطط',
  health: 'الصحة',
  home: 'المنزل',
};

interface EnrichedPlan {
  plan: GoalPlan;
  progress: number;
  nextStep: PlanNextStep;
}

export const PlansOverview: React.FC = () => {
  const navigate = useNavigate();
  const todayStr = useMemo(() => getLocalDateString(), []);
  const [enrichedPlans, setEnrichedPlans] = useState<EnrichedPlan[]>([]);
  const [activeCourses, setActiveCourses] = useState<LearningItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [wipSnoozed, setWipSnoozed] = useState<boolean>(() => isWipBannerSnoozed('plans'));
  const [lastReviewDate, setLastReviewDate] = useState<string | null>(() => getLastWeeklyReviewDate());

  // Inline custom amount entry for financial goals
  const [customAmountPlanId, setCustomAmountPlanId] = useState<string | null>(null);
  const [customAmountText, setCustomAmountText] = useState('');
  const [floatingDelta, setFloatingDelta] = useState<{ planId: string; text: string; key: number } | null>(null);

  const loadSnapshot = useCallback(async () => {
    const [allPlans, allCourses] = await Promise.all([
      db.plans.toArray(),
      db.learningItems.toArray(),
    ]);
    const active = allPlans
      .filter((p) => p.status === 'active')
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    const enriched = await Promise.all(
      active.map(async (plan) => {
        const [progress, nextStep] = await Promise.all([
          calculatePlanProgress(plan.id),
          getPlanNextStep(plan.id),
        ]);
        return { plan, progress, nextStep };
      })
    );

    const courses = allCourses
      .filter((c) => c.status === 'active' && c.completedUnits < c.totalUnits)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    return { enriched, courses };
  }, []);

  useEffect(() => {
    const sub = liveQuery(() => loadSnapshot()).subscribe({
      next: ({ enriched, courses }) => {
        setEnrichedPlans(enriched);
        setActiveCourses(courses);
        setLoading(false);
      },
      error: (err) => {
        console.error('Failed to load focus board:', err);
        setLoading(false);
      },
    });
    return () => sub.unsubscribe();
  }, [loadSnapshot]);

  useEffect(() => {
    const handleMeta = () => {
      setWipSnoozed(isWipBannerSnoozed('plans'));
      setLastReviewDate(getLastWeeklyReviewDate());
      void loadSnapshot().then(({ enriched, courses }) => {
        setEnrichedPlans(enriched);
        setActiveCourses(courses);
      });
    };
    window.addEventListener(PLAN_META_CHANGED_EVENT, handleMeta);
    return () => window.removeEventListener(PLAN_META_CHANGED_EVENT, handleMeta);
  }, [loadSnapshot]);

  const isReviewSuggested = useMemo(() => {
    const dow = new Date().getDay(); // 4 = Thu, 5 = Fri
    if (dow === 4 || dow === 5) return lastReviewDate !== todayStr;
    if (!lastReviewDate) return false;
    const diffDays = (Date.parse(`${todayStr}T00:00:00`) - Date.parse(`${lastReviewDate}T00:00:00`)) / 86_400_000;
    return diffDays >= 7;
  }, [lastReviewDate, todayStr]);

  const showWipBanner = (enrichedPlans.length > 3 || activeCourses.length > 2) && !wipSnoozed;

  const handleCompleteNextStep = async (item: EnrichedPlan) => {
    const { plan, nextStep } = item;
    if (!nextStep) return;

    if (nextStep.kind === 'milestone') {
      await toggleMilestoneCompletion(nextStep.milestone.id);
      const nextProgress = await calculatePlanProgress(plan.id);
      if (nextProgress >= 100) {
        celebrateCalmly('goal');
        toast.success(`مبارك الإنجاز! أنهيت كل مراحل «${plan.title}»`);
      } else {
        celebrateCalmly('milestone');
        toast.success(`عاش! أتممت «${nextStep.milestone.title}»`, {
          action: {
            label: 'تراجع',
            onClick: () => {
              void toggleMilestoneCompletion(nextStep.milestone.id);
            },
          },
        });
      }
      return;
    }

    if (nextStep.kind === 'task') {
      await toggleTaskCompletion(nextStep.task.id, todayStr);
      const nextProgress = await calculatePlanProgress(plan.id);
      if (nextProgress >= 100) celebrateCalmly('goal');
      toast.success(`تم إنجاز «${nextStep.task.title}»`, {
        action: {
          label: 'تراجع',
          onClick: () => {
            void toggleTaskCompletion(nextStep.task.id, todayStr);
          },
        },
      });
      return;
    }

    if (nextStep.kind === 'learning') {
      const course = nextStep.item;
      const prevUnits = course.completedUnits;
      const step = course.itemType === 'book' || course.unitLabel === 'page' ? Math.max(5, Math.min(10, course.targetDailyUnits || 10)) : 1;
      const res = await logLearningProgress({ learningItemId: course.id, unitsCompleted: step, logDate: todayStr });
      if (!res) return;
      if (res.item.completedUnits >= res.item.totalUnits) {
        celebrateCalmly('goal');
        toast.success(`مبارك! أتممت «${course.title}» بحمد الله`);
      } else {
        toast.success(`عاش! +${step} ${getUnitLabelAr(course.unitLabel)} في «${course.title}»`, {
          action: {
            label: 'تراجع',
            onClick: () => {
              void setLearningCompletedUnits({ learningItemId: course.id, completedUnits: prevUnits, logDate: todayStr });
            },
          },
        });
      }
    }
  };

  const handleFinancialIncrement = async (plan: GoalPlan, delta: number) => {
    if (!Number.isFinite(delta) || delta <= 0) return;
    const updated = incrementPlanFinancialAmount(plan.id, delta);
    if (!updated) return;

    setFloatingDelta({ planId: plan.id, text: `+${delta.toLocaleString('ar-EG')} ${updated.currency}`, key: Date.now() });
    setTimeout(() => {
      setFloatingDelta((curr) => (curr?.planId === plan.id ? null : curr));
    }, 750);

    if (updated.currentAmount >= updated.targetAmount) {
      celebrateCalmly('goal');
      toast.success(`مبارك! حققت هدف «${plan.title}» بالكامل 🎉`);
    } else {
      toast.success(
        `عاش! رصيد «${plan.title}» وصل لـ ${updated.currentAmount.toLocaleString('ar-EG')} ${updated.currency}`,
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
    const res = await logLearningProgress({ learningItemId: course.id, unitsCompleted: step, logDate: todayStr });
    if (!res) return;

    if (res.item.completedUnits >= res.item.totalUnits) {
      celebrateCalmly('goal');
      toast.success(`مبارك! أتممت «${course.title}» بحمد الله`);
    } else {
      toast.success(`عاش! +${step} ${getUnitLabelAr(course.unitLabel)} في «${course.title}»`, {
        action: {
          label: 'تراجع',
          onClick: () => {
            void setLearningCompletedUnits({ learningItemId: course.id, completedUnits: prevUnits, logDate: todayStr });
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
    toast.success('تم تفعيل الهدف في لوحة التركيز!');
  };

  return (
    <SpaceShell
      icon="🧭"
      title="بوصلة التركيز"
      subtitle="خطوة صغيرة ثابتة كل يوم أفضل من ضغط ٣ أيام"
      actions={
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={() => setIsReviewOpen(true)}
          className={cn(
            'min-h-11 px-4 rounded-xl border text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition-all',
            isReviewSuggested
              ? 'bg-warning-soft border-warning-border text-warning-text shadow-xs'
              : 'bg-bg-surface border-border-default text-text-primary hover:border-space-border'
          )}
        >
          <Sparkles className="size-4 shrink-0" />
          <span>مراجعة الأسبوع (١٠ د)</span>
        </motion.button>
      }
    >
      <div className="space-y-6 pb-20 text-right font-['Tajawal']">
        {/* Soft Anti-Burnout WIP Limit Banner */}
        <AnimatePresence>
          {showWipBanner && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="rounded-2xl border border-warning-border bg-warning-soft/75 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-black text-warning-text">
                  <Sparkles className="size-4 shrink-0" />
                  <span>لحماية طاقتك من الإرهاق</span>
                </div>
                <p className="text-xs leading-relaxed text-text-secondary">
                  عندك حالياً <strong className="font-mono">{enrichedPlans.length}</strong> خطط و
                  <strong className="font-mono"> {activeCourses.length}</strong> دورات نشطة معاً. الأنسب للثبات بدون ضغط هو{' '}
                  <strong>٣ خطط ودورتين</strong> بس. تحب نركن الباقي في قائمة الانتظار؟
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => navigate('/plans/list')}
                  className="min-h-11 px-3.5 rounded-xl bg-bg-surface border border-warning-border text-xs font-bold text-text-primary hover:bg-bg-subtle cursor-pointer"
                >
                  ترتيب قائمة الانتظار
                </button>
                <button
                  type="button"
                  onClick={() => {
                    snoozeWipBanner('plans', 48);
                    setWipSnoozed(true);
                  }}
                  className="min-h-11 px-3 rounded-xl text-xs font-bold text-text-muted hover:text-text-primary cursor-pointer"
                >
                  سأكمل هكذا حالياً
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Loading State */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="h-44 rounded-3xl bg-bg-subtle animate-pulse" />
            <div className="h-44 rounded-3xl bg-bg-subtle animate-pulse" />
          </div>
        ) : enrichedPlans.length === 0 && activeCourses.length === 0 ? (
          /* Serene Empty State with 3 Tailored 1-Tap Starters */
          <div className="rounded-3xl border border-border-default bg-bg-surface shadow-[var(--shadow-card)] p-7 sm:p-10 text-center space-y-5">
            <svg
              viewBox="0 0 120 120"
              className="mx-auto size-20 text-space-text"
              fill="none"
              aria-hidden="true"
            >
              <circle cx="60" cy="60" r="52" stroke="currentColor" strokeOpacity="0.14" strokeWidth="2" />
              <circle cx="60" cy="60" r="36" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2" strokeDasharray="4 6" />
              <circle cx="60" cy="60" r="20" fill="currentColor" fillOpacity="0.1" />
              <path d="M60 36 L68 60 L60 84 L52 60 Z" fill="currentColor" fillOpacity="0.75" />
            </svg>

            <div className="space-y-1.5">
              <h2 className="text-base sm:text-lg font-black text-text-primary">
                صفحة بيضاء هادئة
              </h2>
              <p className="text-xs sm:text-sm text-text-muted max-w-md mx-auto leading-relaxed">
                ابدأ بخطة واحدة بس تهمك الشهر ده — أي فكرة تانية تقدر تركنها في قائمة الانتظار بأمان.
              </p>
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => setIsPlanModalOpen(true)}
              className="min-h-11 px-6 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Plus className="size-4" />
              <span>إنشاء خطة جديدة</span>
            </motion.button>

            <div className="pt-4 border-t border-border-subtle space-y-2.5">
              <span className="text-[11px] font-bold text-text-muted block">أو فعّل هدفاً سريعاً بضغطة:</span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 max-w-2xl mx-auto">
                <button
                  type="button"
                  onClick={() => void handleQuickStartPreset('baqarah')}
                  className="min-h-11 p-3 rounded-2xl bg-bg-subtle hover:bg-space-soft border border-border-default hover:border-space-border text-xs font-bold text-text-primary cursor-pointer"
                >
                  🕌 حفظ وتدبر سورة البقرة
                </button>
                <button
                  type="button"
                  onClick={() => void handleQuickStartPreset('dotnet')}
                  className="min-h-11 p-3 rounded-2xl bg-bg-subtle hover:bg-space-soft border border-border-default hover:border-space-border text-xs font-bold text-text-primary cursor-pointer"
                >
                  💼 مسار .NET Full-Stack
                </button>
                <button
                  type="button"
                  onClick={() => void handleQuickStartPreset('bike')}
                  className="min-h-11 p-3 rounded-2xl bg-bg-subtle hover:bg-success-soft border border-border-default hover:border-success-border text-xs font-bold text-text-primary cursor-pointer"
                >
                  🚲 ادخار لشراء عجلة
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* SECTION 1: Active Focus Plans ("Next Step Only") */}
            {enrichedPlans.length > 0 && (
              <section className="space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="size-8 rounded-xl bg-space-soft text-space-text flex items-center justify-center">
                      <Target className="size-4" />
                    </div>
                    <h2 className="text-base font-black text-text-primary">تركيزي الآن</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsPlanModalOpen(true)}
                    className="min-h-10 px-3 rounded-xl bg-bg-surface border border-border-default hover:border-space-border text-xs font-bold text-text-primary inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="size-3.5" />
                    <span>خطة جديدة</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <AnimatePresence initial={false}>
                    {enrichedPlans.map((entry) => {
                      const { plan, progress, nextStep } = entry;
                      const isFinancial = nextStep?.kind === 'financial';
                      const finMeta = isFinancial ? nextStep.meta : null;

                      return (
                        <motion.div
                          key={plan.id}
                          layout="position"
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.97 }}
                          className="relative rounded-3xl border border-border-default bg-bg-surface p-4 sm:p-5 shadow-[var(--shadow-card)] flex flex-col gap-3.5 min-w-0"
                        >
                          {/* Top Row */}
                          <div className="flex items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className={cn(
                                  'size-10 rounded-xl flex items-center justify-center shrink-0 text-lg',
                                  isFinancial ? 'bg-success-soft text-success-text' : 'bg-space-soft text-space-text'
                                )}
                              >
                                {isFinancial ? <Wallet className="size-5" /> : CATEGORY_ICONS[plan.category] || '🎯'}
                              </div>
                              <h3 className="text-[15px] font-black text-text-primary truncate">{plan.title}</h3>
                            </div>

                            {isFinancial && finMeta ? (
                              <span className="text-xs font-black font-mono text-success-text shrink-0">
                                {finMeta.currentAmount.toLocaleString('ar-EG')} / {finMeta.targetAmount.toLocaleString('ar-EG')} {finMeta.currency}
                              </span>
                            ) : (
                              <span className="text-sm font-black font-mono text-space-text shrink-0">
                                {progress}%
                              </span>
                            )}
                          </div>

                          {/* Slim Animated Progress Bar + Floating +Amount */}
                          <div className="relative">
                            <AnimatePresence>
                              {floatingDelta?.planId === plan.id && (
                                <motion.span
                                  key={floatingDelta.key}
                                  initial={{ opacity: 1, y: 0 }}
                                  animate={{ opacity: 0, y: -20 }}
                                  exit={{ opacity: 0 }}
                                  transition={{ duration: 0.65 }}
                                  className="absolute left-2 -top-5 text-xs font-black font-mono text-success-text pointer-events-none"
                                >
                                  {floatingDelta.text}
                                </motion.span>
                              )}
                            </AnimatePresence>
                            <div className="h-2 w-full rounded-full bg-bg-subtle overflow-hidden">
                              <motion.div
                                className={cn('h-full rounded-full', isFinancial || progress >= 100 ? 'bg-success-base' : 'bg-space-primary')}
                                initial={false}
                                animate={{ width: `${progress}%` }}
                                transition={{ type: 'spring', stiffness: 180, damping: 24 }}
                              />
                            </div>
                          </div>

                          {/* Heart of Card: Financial Quick Pills OR Next Step + 1-Tap Done */}
                          {isFinancial && finMeta ? (
                            <div className="space-y-2">
                              {customAmountPlanId === plan.id ? (
                                <div className="flex items-center gap-2">
                                  <input
                                    type="number"
                                    min={1}
                                    value={customAmountText}
                                    onChange={(e) => setCustomAmountText(e.target.value)}
                                    placeholder={`المبلغ (${finMeta.currency})`}
                                    autoFocus
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') void handleFinancialIncrement(plan, Number(customAmountText));
                                      if (e.key === 'Escape') setCustomAmountPlanId(null);
                                    }}
                                    className="flex-1 min-h-11 px-3 rounded-xl bg-bg-subtle border border-border-default text-xs font-mono text-text-primary focus:outline-none focus:border-success-base"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => void handleFinancialIncrement(plan, Number(customAmountText))}
                                    className="min-h-11 px-4 rounded-xl bg-success-base text-on-accent text-xs font-black cursor-pointer"
                                  >
                                    إضافة
                                  </button>
                                </div>
                              ) : (
                                <div className="grid grid-cols-3 gap-2">
                                  <motion.button
                                    type="button"
                                    whileTap={{ scale: 0.96 }}
                                    onClick={() => void handleFinancialIncrement(plan, 100)}
                                    className="min-h-11 rounded-xl bg-success-soft hover:opacity-90 border border-success-border text-success-text text-xs font-black font-mono cursor-pointer"
                                  >
                                    +100
                                  </motion.button>
                                  <motion.button
                                    type="button"
                                    whileTap={{ scale: 0.96 }}
                                    onClick={() => void handleFinancialIncrement(plan, 500)}
                                    className="min-h-11 rounded-xl bg-success-base hover:opacity-95 text-on-accent text-xs font-black font-mono cursor-pointer"
                                  >
                                    +500
                                  </motion.button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCustomAmountPlanId(plan.id);
                                      setCustomAmountText('');
                                    }}
                                    className="min-h-11 rounded-xl bg-bg-subtle hover:bg-bg-surface-elevated border border-border-default text-text-secondary text-[11px] font-bold cursor-pointer"
                                  >
                                    + مبلغ آخر
                                  </button>
                                </div>
                              )}
                            </div>
                          ) : nextStep && nextStep.kind !== 'financial' ? (
                            <div className="rounded-2xl bg-bg-subtle/80 border border-border-subtle p-3 flex items-center justify-between gap-2.5">
                              <div className="min-w-0 flex-1">
                                <span className="text-[10px] font-bold text-space-text block">الخطوة الجاية</span>
                                <AnimatePresence mode="wait">
                                  <motion.span
                                    key={
                                      nextStep.kind === 'milestone'
                                        ? nextStep.milestone.id
                                        : nextStep.kind === 'task'
                                          ? nextStep.task.id
                                          : `${nextStep.item.id}_${nextStep.item.completedUnits}`
                                    }
                                    initial={{ opacity: 0, y: 6 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -6 }}
                                    transition={{ duration: 0.16 }}
                                    className="text-xs sm:text-sm font-black text-text-primary block truncate"
                                  >
                                    {nextStep.kind === 'milestone'
                                      ? nextStep.milestone.title
                                      : nextStep.kind === 'task'
                                        ? nextStep.task.title
                                        : `${nextStep.item.title} (${getUnitLabelAr(nextStep.item.unitLabel)} #${nextStep.item.completedUnits + 1})`}
                                  </motion.span>
                                </AnimatePresence>
                              </div>

                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.95 }}
                                onClick={() => void handleCompleteNextStep(entry)}
                                className="min-h-11 px-3.5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black inline-flex items-center gap-1 shrink-0 cursor-pointer shadow-xs"
                              >
                                <Check className="size-3.5 stroke-[3]" />
                                <span>تم</span>
                              </motion.button>
                            </div>
                          ) : (
                            <div className="rounded-2xl bg-success-soft/50 border border-success-border/60 p-3 flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-success-text">
                                ما شاء الله! لا توجد خطوات متبقية حالياً
                              </span>
                              <button
                                type="button"
                                onClick={() => navigate(`/plans/list?plan=${plan.id}`)}
                                className="text-[11px] font-black text-space-text hover:opacity-80 cursor-pointer"
                              >
                                إضافة مرحلة
                              </button>
                            </div>
                          )}

                          {/* Quiet Footer */}
                          <div className="flex items-center justify-between pt-0.5 text-[11px] font-bold">
                            <button
                              type="button"
                              onClick={() => navigate(`/plans/list?plan=${plan.id}`)}
                              className="min-h-9 text-text-muted hover:text-space-text inline-flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <span>كل الخطوات</span>
                              <ArrowLeft className="size-3" />
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleParkPlan(plan)}
                              className="min-h-9 text-text-muted hover:text-warning-text inline-flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <PauseCircle className="size-3.5" />
                              <span>أركن للانتظار</span>
                            </button>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              </section>
            )}

            {/* SECTION 2: Active Courses Strip (Max 2 cards for calm focus) */}
            {activeCourses.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="size-8 rounded-xl bg-info-soft text-info-text flex items-center justify-center">
                      <GraduationCap className="size-4" />
                    </div>
                    <h2 className="text-base font-black text-text-primary">دوراتي وكتبي الجارية</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/plans/learning')}
                    className="min-h-9 text-xs font-bold text-space-text hover:opacity-80 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>عرض الكل ({activeCourses.length})</span>
                    <ArrowLeft className="size-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {activeCourses.slice(0, 2).map((course) => {
                    const pct = Math.min(100, Math.round((course.completedUnits / Math.max(1, course.totalUnits)) * 100));
                    const unitAr = getUnitLabelAr(course.unitLabel);
                    const isBook = course.itemType === 'book' || course.unitLabel === 'page';

                    return (
                      <div
                        key={course.id}
                        className="rounded-3xl border border-border-default bg-bg-surface p-4 shadow-[var(--shadow-card)] space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[10px] font-bold text-text-muted block">
                              {SPACE_LABEL_MAP[course.spaceId] ?? course.spaceId} · {course.completedUnits}/{course.totalUnits} {unitAr}
                            </span>
                            <h3 className="text-sm font-black text-text-primary truncate">{course.title}</h3>
                          </div>
                          <span className="text-xs font-black font-mono text-info-text shrink-0">{pct}%</span>
                        </div>

                        <div className="h-1.5 rounded-full bg-bg-subtle overflow-hidden">
                          <motion.div
                            className="h-full rounded-full bg-info-base"
                            initial={false}
                            animate={{ width: `${pct}%` }}
                            transition={{ type: 'spring', stiffness: 180, damping: 24 }}
                          />
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-text-secondary truncate">
                            {isBook
                              ? `صفحة ${course.completedUnits} من ${course.totalUnits}`
                              : `القادم: ${unitAr} #${course.completedUnits + 1}`}
                          </span>
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            onClick={() => void handleQuickLogCourse(course)}
                            className="min-h-10 px-3.5 rounded-xl bg-info-soft hover:opacity-90 border border-info-border text-info-text text-xs font-black inline-flex items-center gap-1 shrink-0 cursor-pointer"
                          >
                            <Play className="size-3" />
                            <span>{isBook ? '+10 ص' : `+1 ${unitAr}`}</span>
                          </motion.button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        )}

        <PlanModal
          isOpen={isPlanModalOpen}
          onClose={() => setIsPlanModalOpen(false)}
          onPlanSaved={() => void loadSnapshot()}
        />

        <WeeklyReviewOverlay open={isReviewOpen} onOpenChange={setIsReviewOpen} />
      </div>
    </SpaceShell>
  );
};
