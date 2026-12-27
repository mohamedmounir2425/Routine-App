import React, { useEffect, useMemo, useState } from 'react';
import { liveQuery } from 'dexie';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  CalendarCheck2,
  Check,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  PauseCircle,
  PlayCircle,
  Sparkles,
  Target,
} from 'lucide-react';
import { db } from '../../../db/database';
import { updatePlan } from '../../../db/goalPlanQueries';
import { setLearningItemStatus } from '../../../db/learningQueries';
import { markWeeklyReviewCompleted } from '../../../db/planMetaStore';
import {
  addItemToDayPlan,
  buildTaskRefKey,
  getDayPlan,
  isItemSelectedForDay,
} from '../../../db/dayPlanQueries';
import type { DayPlan, GoalPlan, LearningItem, LifeTask, PlanMilestone } from '../../../types';
import { getLocalDateString } from '../../../utils/dateUtils';
import { celebrateCalmly } from '../../../utils/celebrate';
import { cn } from '../../../lib/utils';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';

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
  const [dayPlan, setDayPlan] = useState<DayPlan | undefined>(undefined);
  const todayStr = useMemo(() => getLocalDateString(), []);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    const sevenDaysAgoMs = Date.now() - 7 * 86_400_000;
    const sevenDaysAgoDate = getLocalDateString(new Date(sevenDaysAgoMs));

    const sub = liveQuery(async () => {
      const [allPlans, allMs, allTasks, allCourses, allLogs, dp] = await Promise.all([
        db.plans.toArray(),
        db.planMilestones.toArray(),
        db.tasks.toArray(),
        db.learningItems.toArray(),
        db.learningLogs.toArray(),
        getDayPlan(todayStr),
      ]);
      const units = allLogs
        .filter((l) => l.logDate >= sevenDaysAgoDate)
        .reduce((sum, l) => sum + (l.unitsCompleted || 0), 0);
      return { allPlans, allMs, allTasks, allCourses, units, dp };
    }).subscribe({
      next: ({ allPlans, allMs, allTasks, allCourses, units, dp }) => {
        setPlans(allPlans);
        setMilestones(allMs);
        setTasks(allTasks);
        setCourses(allCourses.filter((c) => c.status !== 'archived' && c.status !== 'completed'));
        setLearningUnits7d(units);
        setDayPlan(dp);
      },
    });
    return () => sub.unsubscribe();
  }, [open, todayStr]);

  const sevenDaysAgoIso = useMemo(
    () => new Date(Date.now() - 7 * 86_400_000).toISOString(),
    []
  );

  const completedMs7d = useMemo(
    () => milestones.filter((m) => m.isCompleted && m.completedAt && m.completedAt >= sevenDaysAgoIso).length,
    [milestones, sevenDaysAgoIso]
  );

  const completedTasks7d = useMemo(
    () => tasks.filter((t) => t.isCompleted && t.completedAt && t.completedAt >= sevenDaysAgoIso).length,
    [tasks, sevenDaysAgoIso]
  );

  const activePlans = useMemo(() => plans.filter((p) => p.status === 'active'), [plans]);
  const openPlans = useMemo(() => plans.filter((p) => p.status !== 'completed'), [plans]);
  const activeCourses = useMemo(() => courses.filter((c) => c.status === 'active'), [courses]);

  const handleTogglePlan = async (plan: GoalPlan) => {
    const next = plan.status === 'active' ? 'paused' : 'active';
    await updatePlan(plan.id, { status: next });
  };

  const handleToggleCourse = async (course: LearningItem) => {
    const next = course.status === 'active' ? 'later' : 'active';
    await setLearningItemStatus(course.id, next);
  };

  const handleSendTaskToToday = async (task: LifeTask) => {
    await addItemToDayPlan(todayStr, {
      refKey: buildTaskRefKey(task.id),
      sourceType: 'task',
      taskId: task.id,
    });
    toast.success(`أُضيفت «${task.title}» إلى صفحة اليوم`);
  };

  const handleFinishReview = () => {
    markWeeklyReviewCompleted(todayStr);
    celebrateCalmly('milestone');
    toast.success('أتممت المراجعة الأسبوعية! أسبوع مبارك وهادئ بإذن الله');
    onOpenChange(false);
  };

  const footer = (
    <div className="flex items-center justify-between gap-2 w-full">
      <button
        type="button"
        onClick={() => (step === 1 ? onOpenChange(false) : setStep((s) => (s - 1) as 1 | 2 | 3))}
        className="min-h-11 px-4 rounded-xl text-xs font-bold text-text-muted hover:text-text-primary hover:bg-bg-subtle inline-flex items-center gap-1 cursor-pointer"
      >
        {step > 1 && <ChevronRight className="size-4" />}
        <span>{step === 1 ? 'إغلاق' : 'السابق'}</span>
      </button>

      <div className="flex items-center gap-1.5">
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
          <ChevronLeft className="size-4" />
        </button>
      ) : (
        <button
          type="button"
          onClick={handleFinishReview}
          className="min-h-11 px-5 rounded-xl bg-success-base hover:opacity-95 text-on-accent text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Check className="size-4" />
          <span>أتممت المراجعة</span>
        </button>
      )}
    </div>
  );

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={onOpenChange}
      kind="form"
      title={`المراجعة الأسبوعية (${step} / 3)`}
      description="١٠ دقايق هادئة تضبط فيها بوصلتك للأسبوع الجديد"
      icon={
        <div className="size-10 rounded-xl bg-space-soft text-space-text flex items-center justify-center shrink-0">
          <Sparkles className="size-5" />
        </div>
      }
      footer={footer}
    >
      <AnimatePresence mode="wait">
        {step === 1 && (
          <motion.div
            key="review-step-1"
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 12 }}
            className="space-y-4 font-['Tajawal']"
          >
            <div className="rounded-2xl bg-space-soft/70 border border-space-border p-4 space-y-1">
              <h3 className="text-sm font-black text-text-primary">إنجازك في آخر ٧ أيام</h3>
              <p className="text-xs text-text-secondary leading-relaxed">
                كل خطوة صغيرة بتفرق — تقبّل الله وبارك في وقتك ومجهودك.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-2xl bg-bg-subtle border border-border-default p-3.5 space-y-1">
                <div className="text-2xl font-black font-mono text-space-text">{completedMs7d}</div>
                <div className="text-[11px] font-bold text-text-muted">مراحل منجزة</div>
              </div>
              <div className="rounded-2xl bg-bg-subtle border border-border-default p-3.5 space-y-1">
                <div className="text-2xl font-black font-mono text-success-text">{learningUnits7d}</div>
                <div className="text-[11px] font-bold text-text-muted">حلقات / صفحات</div>
              </div>
              <div className="rounded-2xl bg-bg-subtle border border-border-default p-3.5 space-y-1">
                <div className="text-2xl font-black font-mono text-info-text">{completedTasks7d}</div>
                <div className="text-[11px] font-bold text-text-muted">مهام مكتملة</div>
              </div>
            </div>
          </motion.div>
        )}

        {step === 2 && (
          <motion.div
            key="review-step-2"
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 12 }}
            className="space-y-4 font-['Tajawal']"
          >
            <div className="rounded-2xl bg-warning-soft/65 border border-warning-border p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-warning-text">فحص التوازن وسقف التركيز</span>
              <span className="font-mono font-black text-text-primary">
                خطط: {activePlans.length}/3 · دورات: {activeCourses.length}/2
              </span>
            </div>

            {openPlans.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-text-secondary">
                  <Target className="size-3.5 text-space-text" />
                  <span>الخطط</span>
                </div>
                {openPlans.map((plan) => {
                  const isActive = plan.status === 'active';
                  return (
                    <div
                      key={plan.id}
                      className="rounded-xl border border-border-default bg-bg-subtle/70 p-2.5 flex items-center justify-between gap-2"
                    >
                      <span className="text-xs font-bold text-text-primary truncate">{plan.title}</span>
                      <button
                        type="button"
                        onClick={() => void handleTogglePlan(plan)}
                        className={cn(
                          'min-h-9 px-3 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors',
                          isActive
                            ? 'bg-space-soft border-space-border text-space-text'
                            : 'bg-bg-surface border-border-default text-text-muted'
                        )}
                      >
                        {isActive ? <PauseCircle className="size-3.5" /> : <PlayCircle className="size-3.5" />}
                        <span>{isActive ? 'نشط' : 'في الانتظار'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {courses.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-text-secondary">
                  <GraduationCap className="size-3.5 text-space-text" />
                  <span>الدورات والكتب</span>
                </div>
                {courses.map((course) => {
                  const isActive = course.status === 'active';
                  return (
                    <div
                      key={course.id}
                      className="rounded-xl border border-border-default bg-bg-subtle/70 p-2.5 flex items-center justify-between gap-2"
                    >
                      <span className="text-xs font-bold text-text-primary truncate">{course.title}</span>
                      <button
                        type="button"
                        onClick={() => void handleToggleCourse(course)}
                        className={cn(
                          'min-h-9 px-3 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors',
                          isActive
                            ? 'bg-space-soft border-space-border text-space-text'
                            : 'bg-bg-surface border-border-default text-text-muted'
                        )}
                      >
                        {isActive ? <PauseCircle className="size-3.5" /> : <PlayCircle className="size-3.5" />}
                        <span>{isActive ? 'نشط' : 'في الانتظار'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {openPlans.length === 0 && courses.length === 0 && (
              <p className="text-xs text-text-muted text-center py-6">
                مافيش خطط أو دورات مفتوحة حالياً — تقدر تبدأ بخطة واحدة من اللوحة.
              </p>
            )}
          </motion.div>
        )}

        {step === 3 && (
          <motion.div
            key="review-step-3"
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 12 }}
            className="space-y-3.5 font-['Tajawal']"
          >
            <p className="text-xs text-text-secondary leading-relaxed">
              اختار خطوة واحدة بس من خططك النشطة تحب تبدأ بيها بكرة أو اليوم:
            </p>

            {activePlans.length === 0 ? (
              <div className="rounded-2xl bg-bg-subtle border border-border-default p-6 text-center text-xs text-text-muted">
                ممتاز — لما تفعّل خطة نشطة هتظهر خطوتها الجاية هنا مباشرة.
              </div>
            ) : (
              <div className="space-y-2.5">
                {activePlans.map((plan) => {
                  const nextTask = tasks.find((t) => t.planId === plan.id && !t.isCompleted);
                  const nextMs = milestones
                    .filter((m) => m.planId === plan.id && !m.isCompleted)
                    .sort((a, b) => a.order - b.order)[0];
                  const inToday = nextTask
                    ? isItemSelectedForDay(dayPlan, buildTaskRefKey(nextTask.id))
                    : false;

                  return (
                    <div
                      key={plan.id}
                      className="rounded-2xl border border-border-default bg-bg-subtle/70 p-3.5 flex items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold text-space-text block truncate">
                          {plan.title}
                        </span>
                        <span className="text-xs font-black text-text-primary block truncate">
                          {nextMs?.title ?? nextTask?.title ?? 'كل الخطوات الحالية مكتملة'}
                        </span>
                      </div>

                      {nextTask && (
                        <button
                          type="button"
                          disabled={inToday}
                          onClick={() => void handleSendTaskToToday(nextTask)}
                          className={cn(
                            'min-h-9 px-3 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer',
                            inToday
                              ? 'bg-success-soft border-success-border text-success-text'
                              : 'bg-bg-surface border-border-default text-text-primary hover:border-space-border'
                          )}
                        >
                          <CalendarCheck2 className="size-3.5" />
                          <span>{inToday ? 'في يومي' : 'أضف ليومي'}</span>
                        </button>
                      )}
                    </div>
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
