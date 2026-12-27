import React, { useEffect, useMemo, useState } from 'react';
import { liveQuery } from 'dexie';
import { AnimatePresence, motion } from 'framer-motion';
import NumberFlow from '@number-flow/react';
import { Sparkle } from '@phosphor-icons/react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../../../db/database';
import { updatePlan } from '../../../db/goalPlanQueries';
import { setLearningItemStatus } from '../../../db/learningQueries';
import { markWeeklyReviewCompleted } from '../../../db/planMetaStore';
import { addItemToDayPlan, buildTaskRefKey } from '../../../db/dayPlanQueries';
import { saveTask } from '../../../db/taskQueries';
import type { GoalPlan, LearningItem, LifeTask, PlanMilestone } from '../../../types';
import { addDaysToLocalDate, getLocalDateString } from '../../../utils/dateUtils';
import { celebrateCalmly } from '../../../utils/celebrate';
import { blurActiveElement } from '../../../hooks/useVisualViewport';
import { cn } from '../../../lib/utils';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { planCategoryToSpaceId } from '../planCategoryTheme';

interface WeeklyReviewOverlayProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const WeeklyReviewOverlay: React.FC<WeeklyReviewOverlayProps> = ({ open, onOpenChange }) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [plans, setPlans] = useState<GoalPlan[]>([]);
  const [milestones, setMilestones] = useState<PlanMilestone[]>([]);
  const [tasks, setTasks] = useState<LifeTask[]>([]);
  const [courses, setCourses] = useState<LearningItem[]>([]);
  const [learningUnits7d, setLearningUnits7d] = useState(0);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const todayStr = useMemo(() => getLocalDateString(), []);
  const tomorrowStr = useMemo(() => addDaysToLocalDate(todayStr, 1), [todayStr]);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setSubmitting(false);
    const sevenDaysAgoDate = addDaysToLocalDate(todayStr, -6);

    const sub = liveQuery(async () => {
      const [allPlans, allMs, allTasks, allCourses, allLogs] = await Promise.all([
        db.plans.toArray(),
        db.planMilestones.toArray(),
        db.tasks.toArray(),
        db.learningItems.toArray(),
        db.learningLogs.toArray(),
      ]);
      const units = allLogs
        .filter((l) => l.logDate >= sevenDaysAgoDate)
        .reduce((sum, l) => sum + (l.unitsCompleted || 0), 0);
      return { allPlans, allMs, allTasks, allCourses, units };
    }).subscribe({
      next: ({ allPlans, allMs, allTasks, allCourses, units }) => {
        setPlans(allPlans);
        setMilestones(allMs);
        setTasks(allTasks);
        setCourses(allCourses.filter((c) => c.status !== 'archived' && c.status !== 'completed'));
        setLearningUnits7d(units);
      },
    });
    return () => sub.unsubscribe();
  }, [open, todayStr]);

  const sevenDaysAgoIso = useMemo(
    () => new Date(Date.now() - 7 * 86_400_000).toISOString(),
    []
  );

  const completedMs7d = useMemo(
    () =>
      milestones.filter(
        (m) => m.isCompleted && m.completedAt && m.completedAt >= sevenDaysAgoIso
      ).length,
    [milestones, sevenDaysAgoIso]
  );

  const completedTasks7d = useMemo(
    () =>
      tasks.filter(
        (t) => t.isCompleted && t.completedAt && t.completedAt >= sevenDaysAgoIso
      ).length,
    [tasks, sevenDaysAgoIso]
  );

  const activePlans = useMemo(() => plans.filter((p) => p.status === 'active'), [plans]);
  const openPlans = useMemo(() => plans.filter((p) => p.status !== 'completed'), [plans]);
  const activeCourses = useMemo(() => courses.filter((c) => c.status === 'active'), [courses]);

  useEffect(() => {
    if (open && !selectedPlanId && activePlans.length > 0) {
      setSelectedPlanId(activePlans[0].id);
    }
  }, [open, selectedPlanId, activePlans]);

  const handleTogglePlan = async (plan: GoalPlan) => {
    const next = plan.status === 'active' ? 'paused' : 'active';
    await updatePlan(plan.id, { status: next });
  };

  const handleToggleCourse = async (course: LearningItem) => {
    const next = course.status === 'active' ? 'later' : 'active';
    await setLearningItemStatus(course.id, next);
  };

  const closeOverlay = () => {
    blurActiveElement();
    onOpenChange(false);
  };

  const handleFinishReview = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const selectedPlan = activePlans.find((p) => p.id === selectedPlanId);
      if (selectedPlan) {
        const nextMs = milestones
          .filter((m) => m.planId === selectedPlan.id && !m.isCompleted)
          .sort((a, b) => a.order - b.order)[0];
        const nextTask = tasks.find(
          (t) => t.planId === selectedPlan.id && !t.isCompleted && !t.isRecurring
        );

        const targetTitle = nextMs?.title ?? nextTask?.title;
        if (targetTitle) {
          const nowIso = new Date().toISOString();
          let taskToPin: LifeTask;
          const matchingTask = nextTask ?? tasks.find((t) => t.planId === selectedPlan.id && !t.isCompleted && t.milestoneId === nextMs?.id);
          if (matchingTask) {
            taskToPin = {
              ...matchingTask,
              dueDate: tomorrowStr,
              scheduledTime: '06:20',
              isSomeday: false,
              updatedAt: nowIso,
            };
            await saveTask(taskToPin);
          } else {
            taskToPin = {
              id: `task_review_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              spaceId: planCategoryToSpaceId(selectedPlan.category),
              title: targetTitle,
              dueDate: tomorrowStr,
              scheduledTime: '06:20',
              priority: 'high',
              status: 'TODO',
              isCompleted: false,
              sourceType: 'plan',
              sourceId: selectedPlan.id,
              planId: selectedPlan.id,
              milestoneId: nextMs?.id,
              focusSessions: [],
              createdAt: nowIso,
              updatedAt: nowIso,
            };
            await saveTask(taskToPin);
          }
          await addItemToDayPlan(tomorrowStr, {
            refKey: buildTaskRefKey(taskToPin.id),
            sourceType: 'task',
            taskId: taskToPin.id,
            isEssential: true,
          });
        }
      }

      markWeeklyReviewCompleted(todayStr);
      celebrateCalmly('milestone');
      toast.success('أتممت المراجعة الأسبوعية — أسبوع مبارك بإذن الله');
      closeOverlay();
    } finally {
      setSubmitting(false);
    }
  };

  const footer = (
    <div className="flex items-center justify-between gap-2 w-full">
      <button
        type="button"
        onClick={() => (step === 1 ? closeOverlay() : setStep((s) => (s - 1) as 1 | 2 | 3))}
        className="min-h-11 px-4 rounded-xl text-xs font-bold text-text-muted hover:text-text-primary inline-flex items-center gap-1 cursor-pointer"
      >
        {step > 1 && <ChevronRight className="size-4" strokeWidth={1.75} />}
        <span>{step === 1 ? 'إغلاق' : 'السابق'}</span>
      </button>

      <div className="flex items-center gap-1.5" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <span
            key={n}
            className={cn(
              'h-1.5 rounded-full transition-all',
              step === n ? 'w-5 bg-space-primary' : 'w-1.5 bg-border-strong'
            )}
          />
        ))}
      </div>

      {step < 3 ? (
        <button
          type="button"
          onClick={() => setStep((s) => (s + 1) as 1 | 2 | 3)}
          className="min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black inline-flex items-center gap-1 cursor-pointer"
        >
          <span>التالي</span>
          <ChevronLeft className="size-4" strokeWidth={1.75} />
        </button>
      ) : (
        <button
          type="button"
          disabled={submitting}
          onClick={() => void handleFinishReview()}
          className="min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          <Check className="size-4" strokeWidth={2} />
          <span>أتممت المراجعة</span>
        </button>
      )}
    </div>
  );

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={(next) => {
        if (!next) closeOverlay();
      }}
      kind="form"
      title={`المراجعة الأسبوعية (${step}/3)`}
      description="وقفة هادئة تضبط فيها بوصلتك للأسبوع الجديد"
      icon={
        <div className="size-10 rounded-xl bg-space-soft text-space-text flex items-center justify-center shrink-0">
          <Sparkle className="size-5" weight="duotone" />
        </div>
      }
      footer={footer}
    >
      <AnimatePresence mode="wait">
        {step === 1 && (
          <motion.div
            key="review-step-1"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="space-y-4 font-['Tajawal'] text-right"
          >
            <p className="text-sm text-text-secondary leading-relaxed">
              ملخص إنجازك في آخر 7 أيام — كل خطوة صغيرة تصنع فرقاً حقيقياً.
            </p>

            {/* 3 flat numbers in a single hairline row (Zero nested boxes) */}
            <div className="grid grid-cols-3 divide-x divide-x-reverse divide-border-subtle py-5 border-y border-border-subtle text-center">
              <div className="space-y-1 px-2">
                <NumberFlow
                  value={completedMs7d}
                  locales="en-US"
                  className="font-mono tabular-nums text-3xl font-black text-text-primary block"
                />
                <span className="text-[11px] font-medium text-text-muted block">مراحل منجزة</span>
              </div>
              <div className="space-y-1 px-2">
                <NumberFlow
                  value={learningUnits7d}
                  locales="en-US"
                  className="font-mono tabular-nums text-3xl font-black text-text-primary block"
                />
                <span className="text-[11px] font-medium text-text-muted block">وحدات تعلم</span>
              </div>
              <div className="space-y-1 px-2">
                <NumberFlow
                  value={completedTasks7d}
                  locales="en-US"
                  className="font-mono tabular-nums text-3xl font-black text-text-primary block"
                />
                <span className="text-[11px] font-medium text-text-muted block">مهام مكتملة</span>
              </div>
            </div>
          </motion.div>
        )}

        {step === 2 && (
          <motion.div
            key="review-step-2"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="space-y-3 font-['Tajawal'] text-right"
          >
            <div className="flex items-center justify-between text-xs pb-2 border-b border-border-subtle">
              <span className="font-bold text-text-secondary">توازن التركيز</span>
              <span className="font-mono tabular-nums font-bold text-text-muted">
                خطط نشطة: {activePlans.length}/3 · دورات: {activeCourses.length}/2
              </span>
            </div>

            {openPlans.length === 0 && courses.length === 0 ? (
              <p className="text-xs text-text-muted text-center py-6">
                لا توجد خطط أو دورات مفتوحة حالياً.
              </p>
            ) : (
              <div className="divide-y divide-border-subtle">
                {openPlans.map((plan) => {
                  const isActive = plan.status === 'active';
                  return (
                    <div
                      key={plan.id}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <span className="text-xs sm:text-sm font-bold text-text-primary truncate">
                        {plan.title}
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isActive}
                        aria-label={`تبديل حالة ${plan.title}`}
                        onClick={() => void handleTogglePlan(plan)}
                        className="inline-flex items-center gap-2 shrink-0 cursor-pointer min-h-9"
                      >
                        <span className="text-[11px] font-medium text-text-muted">
                          {isActive ? 'نشط' : 'انتظار'}
                        </span>
                        <span
                          className={cn(
                            'relative inline-flex h-5 w-9 shrink-0 rounded-full border transition-colors',
                            isActive
                              ? 'bg-space-primary border-space-primary'
                              : 'bg-bg-subtle border-border-default'
                          )}
                        >
                          <span
                            className={cn(
                              'pointer-events-none inline-block size-3.5 rounded-full bg-bg-surface shadow-xs transition-transform my-auto',
                              isActive ? '-translate-x-4' : '-translate-x-0.5'
                            )}
                          />
                        </span>
                      </button>
                    </div>
                  );
                })}

                {courses.map((course) => {
                  const isActive = course.status === 'active';
                  return (
                    <div
                      key={course.id}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <span className="text-xs sm:text-sm font-bold text-text-primary truncate block">
                          {course.title}
                        </span>
                        <span className="text-[10px] text-text-muted">دورة</span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isActive}
                        aria-label={`تبديل حالة ${course.title}`}
                        onClick={() => void handleToggleCourse(course)}
                        className="inline-flex items-center gap-2 shrink-0 cursor-pointer min-h-9"
                      >
                        <span className="text-[11px] font-medium text-text-muted">
                          {isActive ? 'نشط' : 'انتظار'}
                        </span>
                        <span
                          className={cn(
                            'relative inline-flex h-5 w-9 shrink-0 rounded-full border transition-colors',
                            isActive
                              ? 'bg-space-primary border-space-primary'
                              : 'bg-bg-subtle border-border-default'
                          )}
                        >
                          <span
                            className={cn(
                              'pointer-events-none inline-block size-3.5 rounded-full bg-bg-surface shadow-xs transition-transform my-auto',
                              isActive ? '-translate-x-4' : '-translate-x-0.5'
                            )}
                          />
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}

        {step === 3 && (
          <motion.div
            key="review-step-3"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="space-y-3 font-['Tajawal'] text-right"
          >
            <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
              اختر خطوة واحدة لتثبيتها لبكرة الصبح (06:20):
            </p>

            {activePlans.length === 0 ? (
              <p className="text-xs text-text-muted text-center py-6">
                فعّل خطة نشطة لتختار خطوتك القادمة منها.
              </p>
            ) : (
              <div className="divide-y divide-border-subtle border-y border-border-subtle">
                {activePlans.map((plan) => {
                  const nextMs = milestones
                    .filter((m) => m.planId === plan.id && !m.isCompleted)
                    .sort((a, b) => a.order - b.order)[0];
                  const nextTask = tasks.find(
                    (t) => t.planId === plan.id && !t.isCompleted && !t.isRecurring
                  );
                  const stepLabel = nextMs?.title ?? nextTask?.title ?? 'لا توجد خطوة متبقية';
                  const selected = selectedPlanId === plan.id;

                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setSelectedPlanId(selected ? null : plan.id)}
                      className="w-full py-3 flex items-center justify-between gap-3 text-right cursor-pointer"
                    >
                      <div className="min-w-0">
                        <span className="text-[11px] font-medium text-text-muted block truncate">
                          {plan.title}
                        </span>
                        <span className="text-xs sm:text-sm font-bold text-text-primary block truncate">
                          {stepLabel}
                        </span>
                      </div>
                      <span
                        className={cn(
                          'size-6 rounded-full border flex items-center justify-center shrink-0 transition-colors',
                          selected
                            ? 'bg-space-primary border-space-primary text-space-primary-fg'
                            : 'border-border-strong bg-bg-surface'
                        )}
                      >
                        {selected && <Check className="size-3.5" strokeWidth={2.5} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </ResponsiveOverlay>
  );
};
