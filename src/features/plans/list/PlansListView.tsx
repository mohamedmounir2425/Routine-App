import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { liveQuery } from 'dexie';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  Check,
  ChevronDown,
  Clock,
  Edit3,
  GraduationCap,
  PauseCircle,
  PlayCircle,
  Plus,
  Sparkles,
  Target,
  Trash2,
  Wallet,
} from 'lucide-react';
import { db } from '../../../db/database';
import { SpaceShell } from '../../../components/layout/SpaceShell';
import type { GoalPlan, LearningItem, LifeTask, PlanCategory, PlanMilestone } from '../../../types';
import {
  calculatePlanProgress,
  deleteMilestone,
  deletePlan,
  saveMilestone,
  toggleMilestoneCompletion,
  updatePlan,
} from '../../../db/goalPlanQueries';
import { toggleTaskCompletion } from '../../../db/taskQueries';
import {
  PLAN_META_CHANGED_EVENT,
  getPlanFinancialMeta,
  incrementPlanFinancialAmount,
  isWipBannerSnoozed,
  snoozeWipBanner,
} from '../../../db/planMetaStore';
import { getUnitLabelAr } from '../../../db/learningPacingStore';
import { celebrateCalmly } from '../../../utils/celebrate';
import { cn } from '../../../lib/utils';
import { ConfirmOverlay } from '../../../components/ui/ResponsiveOverlay';
import { PlanModal } from './PlanModal';

const CATEGORY_OPTIONS: Array<{ key: 'all' | PlanCategory; label: string; icon: string }> = [
  { key: 'all', label: 'الكل', icon: '✨' },
  { key: 'faith', label: 'إيماني', icon: '🕌' },
  { key: 'career', label: 'مهني', icon: '💼' },
  { key: 'finance', label: 'مالي', icon: '💰' },
  { key: 'health', label: 'صحي', icon: '🏋️' },
  { key: 'personal', label: 'شخصي', icon: '🌱' },
];

const CATEGORY_MAP: Record<PlanCategory, { label: string; icon: string }> = {
  faith: { label: 'إيماني', icon: '🕌' },
  career: { label: 'مهني', icon: '💼' },
  finance: { label: 'مالي', icon: '💰' },
  health: { label: 'صحي', icon: '🏋️' },
  personal: { label: 'شخصي', icon: '🌱' },
};

export const PlansListView: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialPlanParam = searchParams.get('plan');

  const [plans, setPlans] = useState<GoalPlan[]>([]);
  const [milestonesMap, setMilestonesMap] = useState<Record<string, PlanMilestone[]>>({});
  const [tasksMap, setTasksMap] = useState<Record<string, LifeTask[]>>({});
  const [coursesMap, setCoursesMap] = useState<Record<string, LearningItem[]>>({});
  const [progressMap, setProgressMap] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<'all' | PlanCategory>('all');
  const [expandedPlans, setExpandedPlans] = useState<Record<string, boolean>>(() =>
    initialPlanParam ? { [initialPlanParam]: true } : {}
  );
  const [showCompleted, setShowCompleted] = useState(false);
  const [wipSnoozed, setWipSnoozed] = useState<boolean>(() => isWipBannerSnoozed('plans'));

  // Inline quick milestone add inputs keyed by planId
  const [quickMsText, setQuickMsText] = useState<Record<string, string>>({});
  // Meta revision ticker to re-read workspaceStorage financial meta
  const [metaVersion, setMetaVersion] = useState(0);

  // Modals
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<GoalPlan | null>(null);
  const [deletePlanTarget, setDeletePlanTarget] = useState<GoalPlan | null>(null);

  const loadAll = useCallback(async () => {
    const [allPlans, allMs, allTasks, allCourses] = await Promise.all([
      db.plans.toArray(),
      db.planMilestones.toArray(),
      db.tasks.toArray(),
      db.learningItems.toArray(),
    ]);

    allPlans.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    const msMap: Record<string, PlanMilestone[]> = {};
    const tMap: Record<string, LifeTask[]> = {};
    const cMap: Record<string, LearningItem[]> = {};
    const pMap: Record<string, number> = {};

    for (const p of allPlans) {
      msMap[p.id] = allMs.filter((m) => m.planId === p.id).sort((a, b) => a.order - b.order);
      tMap[p.id] = allTasks.filter((t) => t.planId === p.id);
      cMap[p.id] = allCourses.filter((c) => c.goalPlanId === p.id && c.status !== 'archived');
      pMap[p.id] = await calculatePlanProgress(p.id);
    }

    return { allPlans, msMap, tMap, cMap, pMap };
  }, []);

  useEffect(() => {
    const sub = liveQuery(() => loadAll()).subscribe({
      next: ({ allPlans, msMap, tMap, cMap, pMap }) => {
        setPlans(allPlans);
        setMilestonesMap(msMap);
        setTasksMap(tMap);
        setCoursesMap(cMap);
        setProgressMap(pMap);
        setLoading(false);
      },
      error: (err) => {
        console.error('Failed to load plans list:', err);
        setLoading(false);
      },
    });
    return () => sub.unsubscribe();
  }, [loadAll, metaVersion]);

  useEffect(() => {
    const onMeta = () => {
      setWipSnoozed(isWipBannerSnoozed('plans'));
      setMetaVersion((v) => v + 1);
    };
    window.addEventListener(PLAN_META_CHANGED_EVENT, onMeta);
    return () => window.removeEventListener(PLAN_META_CHANGED_EVENT, onMeta);
  }, []);

  const filteredPlans = useMemo(
    () => plans.filter((p) => categoryFilter === 'all' || p.category === categoryFilter),
    [plans, categoryFilter]
  );

  const activePlans = useMemo(() => filteredPlans.filter((p) => p.status === 'active'), [filteredPlans]);
  const queuedPlans = useMemo(() => filteredPlans.filter((p) => p.status === 'paused'), [filteredPlans]);
  const completedPlans = useMemo(() => filteredPlans.filter((p) => p.status === 'completed'), [filteredPlans]);
  const totalActiveCount = useMemo(() => plans.filter((p) => p.status === 'active').length, [plans]);

  const handleMoveStatus = async (plan: GoalPlan, nextStatus: 'active' | 'paused' | 'completed') => {
    const prevStatus = plan.status;
    await updatePlan(plan.id, { status: nextStatus });
    if (nextStatus === 'paused') {
      toast(`تم نقل «${plan.title}» لقائمة الانتظار لحماية تركيزك`, {
        action: {
          label: 'تراجع',
          onClick: () => {
            void updatePlan(plan.id, { status: prevStatus });
          },
        },
      });
    } else if (nextStatus === 'active') {
      if (totalActiveCount >= 3) {
        toast('تم التفعيل — عندك أكتر من ٣ خطط نشطة الآن، تقدر تركن واحدة للانتظار في أي وقت', {
          action: {
            label: 'تراجع',
            onClick: () => {
              void updatePlan(plan.id, { status: prevStatus });
            },
          },
        });
      } else {
        toast.success(`تم تفعيل «${plan.title}» في لوحة التركيز`);
      }
    } else {
      celebrateCalmly('goal');
      toast.success(`مبارك الإنجاز! أتممت خطة «${plan.title}»`);
    }
  };

  const handleQuickAddMilestone = async (planId: string) => {
    const title = (quickMsText[planId] || '').trim();
    if (!title) return;
    const existing = milestonesMap[planId] || [];
    const maxOrder = existing.reduce((max, m) => Math.max(max, m.order), 0);
    await saveMilestone({
      planId,
      title,
      order: maxOrder + 1,
      isCompleted: false,
    });
    setQuickMsText((prev) => ({ ...prev, [planId]: '' }));
    toast.success('تمت إضافة المرحلة');
  };

  const handleToggleMilestone = async (plan: GoalPlan, ms: PlanMilestone) => {
    await toggleMilestoneCompletion(ms.id);
    const nextProgress = await calculatePlanProgress(plan.id);
    if (!ms.isCompleted) {
      if (nextProgress >= 100) {
        celebrateCalmly('goal');
        toast.success(`مبارك! أنهيت كل مراحل «${plan.title}» 🎉`);
      } else {
        celebrateCalmly('milestone');
      }
    }
  };

  const handleFinancialAdd = (plan: GoalPlan, delta: number) => {
    const updated = incrementPlanFinancialAmount(plan.id, delta);
    if (!updated) return;
    if (updated.currentAmount >= updated.targetAmount) {
      celebrateCalmly('goal');
      toast.success(`مبارك! حققت هدف «${plan.title}» بالكامل`);
    } else {
      toast.success(`عاش! رصيد «${plan.title}» وصل لـ ${updated.currentAmount.toLocaleString('ar-EG')} ${updated.currency}`, {
        action: {
          label: 'تراجع',
          onClick: () => {
            incrementPlanFinancialAmount(plan.id, -delta);
          },
        },
      });
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!deletePlanTarget) return;
    await deletePlan(deletePlanTarget.id);
    setDeletePlanTarget(null);
    toast.success('تم حذف الخطة');
  };

  return (
    <SpaceShell
      icon="🎯"
      title="الخطط والأهداف"
      subtitle="ركّز على ٣ خطط كحد أقصى، واركن أي فكرة تانية في قائمة الانتظار بأمان"
      actions={
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={() => {
            setEditingPlan(null);
            setPlanModalOpen(true);
          }}
          className="min-h-11 px-4 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
        >
          <Plus className="size-4" />
          <span>خطة جديدة</span>
        </motion.button>
      }
    >
      <div className="space-y-6 pb-20 text-right font-['Tajawal']">
        {/* Horizontal Snap Category Filter */}
        <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5">
          {CATEGORY_OPTIONS.map((opt) => {
            const active = categoryFilter === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setCategoryFilter(opt.key)}
                className={cn(
                  'snap-start shrink-0 min-h-10 px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                  active
                    ? 'bg-space-soft border-space-border text-space-text'
                    : 'bg-bg-surface border-border-default text-text-muted hover:text-text-primary'
                )}
              >
                <span>{opt.icon}</span>
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        {/* Soft WIP Limit Banner */}
        <AnimatePresence>
          {totalActiveCount > 3 && !wipSnoozed && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="rounded-2xl border border-warning-border bg-warning-soft/75 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2 text-xs text-text-secondary">
                <Sparkles className="size-4 text-warning-text shrink-0 mt-0.5" />
                <span>
                  عندك <strong className="font-mono text-warning-text">{totalActiveCount}</strong> خطط نشطة معاً.
                  جرّب تنقل الزيادة لقائمة الانتظار بالأسفل عشان تنجز بهدوء بدون احتراق.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  snoozeWipBanner('plans', 48);
                  setWipSnoozed(true);
                }}
                className="min-h-9 px-3 rounded-xl text-[11px] font-bold text-text-muted hover:text-text-primary shrink-0 cursor-pointer"
              >
                تجاهل مؤقتاً
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {loading ? (
          <div className="space-y-3">
            <div className="h-32 rounded-3xl bg-bg-subtle animate-pulse" />
            <div className="h-24 rounded-3xl bg-bg-subtle animate-pulse" />
          </div>
        ) : (
          <>
            {/* 1. ACTIVE FOCUS GROUP */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Target className="size-4 text-space-text" />
                  <h2 className="text-sm sm:text-base font-black text-text-primary">نشط الآن (التركيز)</h2>
                  <span
                    className={cn(
                      'px-2 py-0.5 rounded-full text-[11px] font-black font-mono border',
                      activePlans.length > 3
                        ? 'bg-warning-soft border-warning-border text-warning-text'
                        : 'bg-space-soft border-space-border text-space-text'
                    )}
                  >
                    {activePlans.length} / 3
                  </span>
                </div>
              </div>

              {activePlans.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-border-strong bg-bg-subtle/40 p-6 text-center text-xs text-text-muted">
                  مافيش خطط نشطة حالياً — اختر خطة أو اثنتين من قائمة الانتظار بالأسفل لتبدأ بهدوء.
                </div>
              ) : (
                <div className="space-y-3">
                  <AnimatePresence initial={false}>
                    {activePlans.map((plan) => {
                      const cat = CATEGORY_MAP[plan.category] ?? { label: plan.category, icon: '🎯' };
                      const milestones = milestonesMap[plan.id] || [];
                      const tasks = tasksMap[plan.id] || [];
                      const courses = coursesMap[plan.id] || [];
                      const progress = progressMap[plan.id] || 0;
                      const isExpanded = Boolean(expandedPlans[plan.id]);
                      const finMeta = getPlanFinancialMeta(plan.id);

                      return (
                        <motion.div
                          key={plan.id}
                          layout="position"
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.98 }}
                          className="rounded-3xl border border-space-border/60 bg-bg-surface p-4 sm:p-5 shadow-[var(--shadow-card)] space-y-3.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2.5">
                            <div className="space-y-1 min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="px-2 py-0.5 rounded-lg bg-bg-subtle border border-border-subtle text-[10px] font-bold text-text-secondary inline-flex items-center gap-1">
                                  <span>{finMeta ? '💰' : cat.icon}</span>
                                  <span>{cat.label}</span>
                                </span>
                                {courses.length > 0 && (
                                  <span className="px-2 py-0.5 rounded-lg bg-info-soft border border-info-border text-[10px] font-bold text-info-text inline-flex items-center gap-1">
                                    <GraduationCap className="size-3" />
                                    <span>{courses.length} دورات مرتبطة</span>
                                  </span>
                                )}
                              </div>
                              <h3 className="text-base font-black text-text-primary break-words">{plan.title}</h3>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className={cn('text-sm font-black font-mono me-1', finMeta ? 'text-success-text' : 'text-space-text')}>
                                {progress}%
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleMoveStatus(plan, 'paused')}
                                className="min-h-9 px-2.5 rounded-xl bg-bg-subtle hover:bg-warning-soft border border-border-default hover:border-warning-border text-[11px] font-bold text-text-secondary hover:text-warning-text inline-flex items-center gap-1 cursor-pointer transition-colors"
                              >
                                <PauseCircle className="size-3.5" />
                                <span className="hidden sm:inline">نقل للانتظار</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPlan(plan);
                                  setPlanModalOpen(true);
                                }}
                                aria-label="تعديل الخطة"
                                className="size-9 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-subtle flex items-center justify-center cursor-pointer"
                              >
                                <Edit3 className="size-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletePlanTarget(plan)}
                                aria-label="حذف الخطة"
                                className="size-9 rounded-xl text-text-muted hover:text-danger-text hover:bg-danger-soft flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="size-4" />
                              </button>
                            </div>
                          </div>

                          {/* Financial Controls OR Progress Bar */}
                          {finMeta ? (
                            <div className="space-y-2.5">
                              <div className="flex items-center justify-between text-xs font-bold">
                                <span className="text-text-secondary inline-flex items-center gap-1">
                                  <Wallet className="size-3.5 text-success-text" />
                                  الرصيد الحالي
                                </span>
                                <span className="font-mono font-black text-success-text">
                                  {finMeta.currentAmount.toLocaleString('ar-EG')} / {finMeta.targetAmount.toLocaleString('ar-EG')} {finMeta.currency}
                                </span>
                              </div>
                              <div className="h-2 rounded-full bg-bg-subtle overflow-hidden">
                                <motion.div
                                  className="h-full rounded-full bg-success-base"
                                  initial={false}
                                  animate={{ width: `${progress}%` }}
                                  transition={{ type: 'spring', stiffness: 180, damping: 24 }}
                                />
                              </div>
                              <div className="flex items-center gap-2">
                                <motion.button
                                  type="button"
                                  whileTap={{ scale: 0.96 }}
                                  onClick={() => handleFinancialAdd(plan, 100)}
                                  className="min-h-10 px-4 rounded-xl bg-success-soft border border-success-border text-success-text text-xs font-black font-mono cursor-pointer"
                                >
                                  +100
                                </motion.button>
                                <motion.button
                                  type="button"
                                  whileTap={{ scale: 0.96 }}
                                  onClick={() => handleFinancialAdd(plan, 500)}
                                  className="min-h-10 px-4 rounded-xl bg-success-base text-on-accent text-xs font-black font-mono cursor-pointer"
                                >
                                  +500
                                </motion.button>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-1.5">
                              <div className="h-1.5 rounded-full bg-bg-subtle overflow-hidden">
                                <motion.div
                                  className="h-full rounded-full bg-space-primary"
                                  initial={false}
                                  animate={{ width: `${progress}%` }}
                                  transition={{ type: 'spring', stiffness: 180, damping: 24 }}
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedPlans((prev) => ({ ...prev, [plan.id]: !prev[plan.id] }))
                                }
                                className="min-h-9 inline-flex items-center gap-1.5 text-[11px] font-bold text-text-muted hover:text-text-primary cursor-pointer"
                              >
                                <span>
                                  المراحل والمرتبطات ({milestones.length} مراحل · {courses.length} دورات · {tasks.length} مهام)
                                </span>
                                <ChevronDown className={cn('size-3.5 transition-transform', isExpanded && 'rotate-180')} />
                              </button>
                            </div>
                          )}

                          {/* Expandable Milestones + Inline Quick-Add */}
                          <AnimatePresence initial={false}>
                            {isExpanded && !finMeta && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0, height: 0 }}
                                className="overflow-hidden"
                              >
                                <div className="pt-3 border-t border-border-subtle space-y-2.5">
                                  {milestones.map((ms) => (
                                    <div
                                      key={ms.id}
                                      className={cn(
                                        'rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs',
                                        ms.isCompleted
                                          ? 'bg-success-soft/40 border-success-border/60 text-text-muted'
                                          : 'bg-bg-subtle/70 border-border-subtle text-text-primary'
                                      )}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => void handleToggleMilestone(plan, ms)}
                                        className="flex items-center gap-2.5 min-w-0 flex-1 text-right cursor-pointer min-h-9"
                                      >
                                        <span
                                          className={cn(
                                            'size-5 rounded-md border flex items-center justify-center shrink-0 transition-colors',
                                            ms.isCompleted
                                              ? 'bg-success-base border-success-base text-on-accent'
                                              : 'border-border-strong'
                                          )}
                                        >
                                          {ms.isCompleted && <Check className="size-3.5 stroke-[3]" />}
                                        </span>
                                        <span className={cn('font-bold truncate', ms.isCompleted && 'line-through')}>
                                          {ms.title}
                                        </span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void deleteMilestone(ms.id)}
                                        aria-label="حذف المرحلة"
                                        className="size-8 rounded-lg text-text-muted hover:text-danger-text hover:bg-danger-soft flex items-center justify-center cursor-pointer"
                                      >
                                        <Trash2 className="size-3.5" />
                                      </button>
                                    </div>
                                  ))}

                                  {/* Inline Quick-Add Milestone */}
                                  <div className="flex items-center gap-2 pt-1">
                                    <input
                                      type="text"
                                      value={quickMsText[plan.id] || ''}
                                      onChange={(e) =>
                                        setQuickMsText((prev) => ({ ...prev, [plan.id]: e.target.value }))
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          void handleQuickAddMilestone(plan.id);
                                        }
                                      }}
                                      placeholder="أضف مرحلة جديدة واضغط Enter..."
                                      className="flex-1 min-h-10 px-3 rounded-xl bg-bg-subtle border border-border-default text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-space-primary"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => void handleQuickAddMilestone(plan.id)}
                                      className="min-h-10 px-3.5 rounded-xl bg-space-soft border border-space-border text-space-text text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Plus className="size-3.5" />
                                      <span>إضافة</span>
                                    </button>
                                  </div>

                                  {/* Linked Courses Preview */}
                                  {courses.length > 0 && (
                                    <div className="pt-2 space-y-1.5">
                                      <span className="text-[10px] font-bold text-text-muted block">الدورات المرتبطة:</span>
                                      {courses.map((c) => (
                                        <div
                                          key={c.id}
                                          className="rounded-xl bg-info-soft/50 border border-info-border/60 px-3 py-2 flex items-center justify-between text-xs"
                                        >
                                          <span className="font-bold text-text-primary truncate">{c.title}</span>
                                          <span className="font-mono text-[11px] text-info-text font-bold shrink-0">
                                            {c.completedUnits}/{c.totalUnits} {getUnitLabelAr(c.unitLabel)}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  {/* Linked Tasks Quick Check */}
                                  {tasks.length > 0 && (
                                    <div className="pt-2 space-y-1.5">
                                      <span className="text-[10px] font-bold text-text-muted block">المهام المرتبطة:</span>
                                      {tasks.map((t) => (
                                        <button
                                          key={t.id}
                                          type="button"
                                          onClick={() => void toggleTaskCompletion(t.id)}
                                          className="w-full rounded-xl bg-bg-subtle border border-border-subtle px-3 py-2 flex items-center gap-2 text-xs text-right cursor-pointer"
                                        >
                                          <span
                                            className={cn(
                                              'size-4 rounded border flex items-center justify-center shrink-0',
                                              t.isCompleted ? 'bg-success-base border-success-base text-on-accent' : 'border-border-strong'
                                            )}
                                          >
                                            {t.isCompleted && <Check className="size-3" />}
                                          </span>
                                          <span className={cn('truncate font-semibold', t.isCompleted && 'line-through text-text-muted')}>
                                            {t.title}
                                          </span>
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              )}
            </section>

            {/* 2. QUEUE GROUP ("في الانتظار") */}
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Clock className="size-4 text-text-muted" />
                <h2 className="text-sm sm:text-base font-black text-text-secondary">
                  في الانتظار (Queue)
                </h2>
                <span className="text-[11px] font-mono font-bold text-text-muted">({queuedPlans.length})</span>
              </div>

              {queuedPlans.length === 0 ? (
                <div className="rounded-2xl border border-border-default bg-bg-subtle/40 p-5 text-center text-xs text-text-muted">
                  قائمة الانتظار فاضية — أي فكرة أو هدف مؤجل حطه هنا عشان ما يشغلش بالك دلوقتي.
                </div>
              ) : (
                <div className="space-y-2">
                  <AnimatePresence initial={false}>
                    {queuedPlans.map((plan) => {
                      const cat = CATEGORY_MAP[plan.category] ?? { label: plan.category, icon: '🎯' };
                      const progress = progressMap[plan.id] || 0;
                      return (
                        <motion.div
                          key={plan.id}
                          layout="position"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.98 }}
                          className="rounded-2xl border border-border-default bg-bg-subtle/60 p-3.5 flex items-center justify-between gap-3 opacity-90 hover:opacity-100 transition-opacity"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="text-lg shrink-0">{cat.icon}</span>
                            <div className="min-w-0">
                              <h3 className="text-sm font-bold text-text-primary truncate">{plan.title}</h3>
                              <span className="text-[11px] text-text-muted font-mono">
                                {cat.label} · {progress}% مكتمل
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.96 }}
                              onClick={() => void handleMoveStatus(plan, 'active')}
                              className="min-h-10 px-3 rounded-xl bg-space-soft hover:opacity-90 border border-space-border text-space-text text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <PlayCircle className="size-3.5" />
                              <span>تفعيل الآن</span>
                            </motion.button>
                            <button
                              type="button"
                              onClick={() => setDeletePlanTarget(plan)}
                              aria-label="حذف الخطة"
                              className="size-9 rounded-xl text-text-muted hover:text-danger-text hover:bg-danger-soft flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              )}
            </section>

            {/* 3. COMPLETED GROUP (Collapsed by default) */}
            {completedPlans.length > 0 && (
              <section className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => setShowCompleted((v) => !v)}
                  className="min-h-10 inline-flex items-center gap-2 text-xs font-bold text-text-muted hover:text-text-primary cursor-pointer"
                >
                  <span>المكتملة 🎉 ({completedPlans.length})</span>
                  <ChevronDown className={cn('size-3.5 transition-transform', showCompleted && 'rotate-180')} />
                </button>
                <AnimatePresence initial={false}>
                  {showCompleted && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden space-y-2"
                    >
                      {completedPlans.map((plan) => (
                        <div
                          key={plan.id}
                          className="rounded-2xl border border-success-border/60 bg-success-soft/35 p-3.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="font-bold text-text-primary truncate">{plan.title}</span>
                          <span className="text-success-text font-black shrink-0">مكتملة ✓</span>
                        </div>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </section>
            )}
          </>
        )}

        <PlanModal
          isOpen={planModalOpen}
          onClose={() => setPlanModalOpen(false)}
          onPlanSaved={() => setMetaVersion((v) => v + 1)}
          initialPlan={editingPlan}
        />

        <ConfirmOverlay
          open={Boolean(deletePlanTarget)}
          title={`حذف خطة «${deletePlanTarget?.title ?? ''}»؟`}
          description="سيتم حذف الخطة ومراحلها (لن تُحذف الدورات المرتبطة بها)."
          confirmLabel="حذف"
          cancelLabel="تراجع"
          onConfirm={() => void handleDeleteConfirmed()}
          onCancel={() => setDeletePlanTarget(null)}
        />
      </div>
    </SpaceShell>
  );
};
