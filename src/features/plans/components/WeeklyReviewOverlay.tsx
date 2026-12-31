import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { liveQuery } from 'dexie';
import { AnimatePresence, motion } from 'framer-motion';
import NumberFlow from '@number-flow/react';
import { Sparkle } from '@phosphor-icons/react';
import { AlertCircle, Check, ChevronLeft, ChevronRight, Clock, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../../../db/database';
import { calculatePlanProgress, updatePlan } from '../../../db/goalPlanQueries';
import {
  computePlanActivityStatus,
  computePlanHealthStatus,
  resolvePlanSpaces,
  resolveTargetLiveProgress,
  type PlanActivityStatus,
  type PlanSpaceKey,
  type TargetLiveProgress,
} from '../../../db/goalCrossSpaceBridge';
import { incrementGoalTargetValue, saveGoalCheckin } from '../../../db/goalTargetsQueries';
import { setLearningItemStatus } from '../../../db/learningQueries';
import { markWeeklyReviewCompleted } from '../../../db/planMetaStore';
import { addItemToDayPlan, buildTaskRefKey } from '../../../db/dayPlanQueries';
import { saveTask } from '../../../db/taskQueries';
import type {
  GoalCheckin,
  GoalHealthStatus,
  GoalPlan,
  GoalTarget,
  LearningItem,
  LifeProject,
  LifeTask,
  PlanMilestone,
} from '../../../types';
import { addDaysToLocalDate, getLocalDateString } from '../../../utils/dateUtils';
import { celebrateCalmly } from '../../../utils/celebrate';
import { blurActiveElement } from '../../../hooks/useVisualViewport';
import { cn } from '../../../lib/utils';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { GoalHealthBadge } from './GoalHealthBadge';
import { planCategoryToSpaceId } from '../planCategoryTheme';
import { PLAN_SPACE_META } from '../planSpaceMeta';

interface WeeklyReviewOverlayProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface ReviewPlanEntry {
  plan: GoalPlan;
  progress: number;
  autoHealth: GoalHealthStatus | null;
  latestCheckin: GoalCheckin | null;
  needsCheckin: boolean;
  activity: PlanActivityStatus;
  primarySpace: PlanSpaceKey;
  manualTarget: { target: GoalTarget; resolved: TargetLiveProgress } | null;
}

interface CheckinDraft {
  healthStatus: GoalHealthStatus;
  note: string;
  touched: boolean;
}

type ReviewStep = 1 | 2 | 3 | 4;
type TimeSlot = '06:20' | '17:35' | '19:30';

const TIME_SLOTS: Array<{ value: TimeSlot; label: string }> = [
  { value: '06:20', label: 'الصباح (06:20)' },
  { value: '17:35', label: 'المغرب (17:35)' },
  { value: '19:30', label: 'المساء (19:30)' },
];

const HEALTH_OPTIONS: Array<{
  id: GoalHealthStatus;
  label: string;
  activeClass: string;
}> = [
  {
    id: 'on_track',
    label: 'على المسار',
    activeClass: 'bg-[var(--pl-on-track-soft)] text-[var(--pl-on-track)] border-[var(--pl-on-track)]/40',
  },
  {
    id: 'at_risk',
    label: 'يحتاج انتباه',
    activeClass: 'bg-[var(--pl-at-risk-soft)] text-[var(--pl-at-risk)] border-[var(--pl-at-risk)]/40',
  },
  {
    id: 'off_track',
    label: 'متأخر',
    activeClass: 'bg-[var(--pl-off-track-soft)] text-[var(--pl-off-track)] border-[var(--pl-off-track)]/40',
  },
];

function formatFocusDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  if (safe < 60) return `${safe} د`;
  const hrs = safe / 60;
  return `${Number.isInteger(hrs) ? hrs : hrs.toFixed(1)} س`;
}

export const WeeklyReviewOverlay: React.FC<WeeklyReviewOverlayProps> = ({ open, onOpenChange }) => {
  const [step, setStep] = useState<ReviewStep>(1);
  const [plans, setPlans] = useState<GoalPlan[]>([]);
  const [activeEntries, setActiveEntries] = useState<ReviewPlanEntry[]>([]);
  const [milestones, setMilestones] = useState<PlanMilestone[]>([]);
  const [tasks, setTasks] = useState<LifeTask[]>([]);
  const [courses, setCourses] = useState<LearningItem[]>([]);
  const [learningUnits7d, setLearningUnits7d] = useState(0);
  const [focusMinutes7d, setFocusMinutes7d] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, CheckinDraft>>({});
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<TimeSlot>('06:20');
  const [submitting, setSubmitting] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);

  const todayStr = useMemo(() => getLocalDateString(), []);
  const tomorrowStr = useMemo(() => addDaysToLocalDate(todayStr, 1), [todayStr]);
  const sevenDaysAgoDate = useMemo(() => addDaysToLocalDate(todayStr, -6), [todayStr]);
  const fiveDaysAgoDate = useMemo(() => addDaysToLocalDate(todayStr, -5), [todayStr]);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setDrafts({});
    setSelectedSlot('06:20');
    setSubmitting(false);
    setDiscardOpen(false);

    const sub = liveQuery(async () => {
      const [
        allPlans,
        allTargets,
        allCheckins,
        allMs,
        allTasks,
        allCourses,
        allLogs,
        allProjects,
        _vaults,
        _workouts,
        _quranLogs,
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
        db.workoutLogs.toArray(),
        db.quranLogs.toArray(),
      ]);
      void _vaults;
      void _workouts;
      void _quranLogs;

      const projectsById = new Map<string, LifeProject>(allProjects.map((p) => [p.id, p]));
      const activePlans = allPlans
        .filter((p) => p.status === 'active' && !p.isArchived)
        .sort((a, b) => {
          const order = (h?: GoalPlan['horizon']) => (h === 'quarter' ? 0 : h === 'year' ? 1 : 2);
          return order(a.horizon) - order(b.horizon) || b.updatedAt.localeCompare(a.updatedAt);
        });

      const entries: ReviewPlanEntry[] = await Promise.all(
        activePlans.map(async (plan) => {
          const progress = await calculatePlanProgress(plan.id);
          const autoHealth = computePlanHealthStatus(plan, progress, todayStr);
          const planTargets = allTargets
            .filter((t) => t.planId === plan.id)
            .sort((a, b) => a.sortOrder - b.sortOrder);
          const planTasks = allTasks.filter((t) => t.planId === plan.id);
          const planMs = allMs.filter((m) => m.planId === plan.id);
          const planCheckins = allCheckins
            .filter((c) => c.planId === plan.id)
            .sort((a, b) => b.logDate.localeCompare(a.logDate) || b.createdAt.localeCompare(a.createdAt));
          const latestStatusCheckin = planCheckins.find((c) => c.kind === 'checkin') ?? planCheckins[0] ?? null;
          const needsCheckin =
            !latestStatusCheckin || latestStatusCheckin.logDate < fiveDaysAgoDate;

          const planCourseIds = Array.from(
            new Set([
              ...allCourses.filter((c) => c.goalPlanId === plan.id && c.status !== 'archived').map((c) => c.id),
              ...planTargets
                .filter((t) => t.kind === 'linked_learning' && Boolean(t.linkedLearningId))
                .map((t) => t.linkedLearningId as string),
            ])
          );

          const activity = computePlanActivityStatus({
            plan,
            milestones: planMs,
            tasks: planTasks,
            checkins: planCheckins,
            linkedLearningIds: planCourseIds,
            learningLogs: allLogs,
            todayStr,
          });
          const { primarySpace } = resolvePlanSpaces({
            plan,
            targets: planTargets,
            tasks: planTasks,
            projectsById,
          });

          const firstManual = planTargets.find((t) => t.kind === 'number' || t.kind === 'currency');
          const manualTarget = firstManual
            ? {
                target: firstManual,
                resolved: await resolveTargetLiveProgress(firstManual, todayStr),
              }
            : null;

          return {
            plan,
            progress,
            autoHealth,
            latestCheckin: latestStatusCheckin,
            needsCheckin,
            activity,
            primarySpace,
            manualTarget,
          };
        })
      );

      const units = allLogs
        .filter((l) => l.logDate >= sevenDaysAgoDate)
        .reduce((sum, l) => sum + (l.unitsCompleted || 0), 0);

      let focusMins = 0;
      for (const task of allTasks) {
        if (!Array.isArray(task.focusSessions)) continue;
        for (const s of task.focusSessions) {
          const d = (s.endedAt || s.startedAt || '').slice(0, 10);
          if (d >= sevenDaysAgoDate && d <= todayStr) {
            focusMins += Number(s.durationMinutes || 0);
          }
        }
      }
      for (const c of allCheckins) {
        if (c.kind === 'focus' && c.logDate >= sevenDaysAgoDate && c.logDate <= todayStr) {
          focusMins += Number(c.durationMinutes || 0);
        }
      }

      return {
        allPlans: allPlans.filter((p) => !p.isArchived),
        entries,
        allMs,
        allTasks,
        openCourses: allCourses.filter((c) => c.status !== 'archived' && c.status !== 'completed'),
        units,
        focusMins: Math.round(focusMins),
      };
    }).subscribe({
      next: ({ allPlans, entries, allMs, allTasks, openCourses, units, focusMins }) => {
        setPlans(allPlans);
        setActiveEntries(entries);
        setMilestones(allMs);
        setTasks(allTasks);
        setCourses(openCourses);
        setLearningUnits7d(units);
        setFocusMinutes7d(focusMins);
      },
    });

    return () => sub.unsubscribe();
  }, [open, todayStr, sevenDaysAgoDate, fiveDaysAgoDate]);

  const completedMs7d = useMemo(
    () =>
      milestones.filter(
        (m) => m.isCompleted && m.completedAt && m.completedAt.slice(0, 10) >= sevenDaysAgoDate
      ).length,
    [milestones, sevenDaysAgoDate]
  );

  const completedTasks7d = useMemo(
    () =>
      tasks.filter(
        (t) => t.isCompleted && t.completedAt && t.completedAt.slice(0, 10) >= sevenDaysAgoDate
      ).length,
    [tasks, sevenDaysAgoDate]
  );

  const openPlans = useMemo(() => plans.filter((p) => p.status !== 'completed'), [plans]);
  const activePlans = useMemo(() => plans.filter((p) => p.status === 'active'), [plans]);
  const activeQuarterPlans = useMemo(
    () => activePlans.filter((p) => p.horizon === 'quarter'),
    [activePlans]
  );
  const pausedAmbitions = useMemo(
    () =>
      plans
        .filter((p) => p.horizon === 'ambition' && p.status !== 'active' && p.status !== 'completed')
        .slice(0, 3),
    [plans]
  );
  const activeCourses = useMemo(() => courses.filter((c) => c.status === 'active'), [courses]);

  useEffect(() => {
    if (open && !selectedPlanId && activeEntries.length > 0) {
      setSelectedPlanId(activeEntries[0].plan.id);
    }
  }, [open, selectedPlanId, activeEntries]);

  const hasDirtyNotes = useMemo(
    () => Object.values(drafts).some((d) => d.note.trim().length > 0 || d.touched),
    [drafts]
  );

  const getDraft = useCallback(
    (entry: ReviewPlanEntry): CheckinDraft => {
      const existing = drafts[entry.plan.id];
      if (existing) return existing;
      return {
        healthStatus: entry.latestCheckin?.healthStatus ?? entry.autoHealth ?? 'on_track',
        note: '',
        touched: false,
      };
    },
    [drafts]
  );

  const updateDraft = (planId: string, entry: ReviewPlanEntry, partial: Partial<CheckinDraft>) => {
    setDrafts((prev) => {
      const base = prev[planId] ?? {
        healthStatus: entry.latestCheckin?.healthStatus ?? entry.autoHealth ?? 'on_track',
        note: '',
        touched: false,
      };
      return {
        ...prev,
        [planId]: { ...base, ...partial },
      };
    });
  };

  const forceClose = () => {
    blurActiveElement();
    setDiscardOpen(false);
    onOpenChange(false);
  };

  const requestClose = () => {
    if (hasDirtyNotes && !submitting) {
      blurActiveElement();
      setDiscardOpen(true);
      return;
    }
    forceClose();
  };

  const handleTogglePlan = async (plan: GoalPlan) => {
    const next = plan.status === 'active' ? 'paused' : 'active';
    await updatePlan(plan.id, { status: next });
  };

  const handleActivateAmbition = async (plan: GoalPlan) => {
    await updatePlan(plan.id, { status: 'active', horizon: 'quarter' });
    toast.success(`تم تفعيل «${plan.title}» للدورة الحالية`);
  };

  const handleToggleCourse = async (course: LearningItem) => {
    const next = course.status === 'active' ? 'later' : 'active';
    await setLearningItemStatus(course.id, next);
  };

  const handleBumpTarget = async (target: GoalTarget) => {
    const delta = target.kind === 'currency' ? 100 : 1;
    const updated = await incrementGoalTargetValue(target.id, delta);
    if (!updated) return;
    toast.success(`+${delta} في «${target.title}»`);
  };

  const getNextLaunchLabel = (planId: string) => {
    const nextMs = milestones
      .filter((m) => m.planId === planId && !m.isCompleted)
      .sort((a, b) => a.order - b.order)[0];
    if (nextMs) return nextMs.title;
    const nextTask = tasks.find((t) => t.planId === planId && !t.isCompleted && !t.isRecurring);
    if (nextTask) return nextTask.title;
    const linkedCourse = courses.find((c) => c.goalPlanId === planId && c.status === 'active');
    if (linkedCourse) return `${linkedCourse.title} (${linkedCourse.completedUnits + 1}/${linkedCourse.totalUnits})`;
    return 'لا توجد خطوة متبقية';
  };

  const handleFinishReview = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      let savedCheckinsCount = 0;
      for (const entry of activeEntries) {
        const draft = drafts[entry.plan.id];
        if (!draft) continue;
        if (draft.note.trim().length === 0 && !draft.touched) continue;
        await saveGoalCheckin({
          planId: entry.plan.id,
          logDate: todayStr,
          kind: 'checkin',
          healthStatus: draft.healthStatus,
          progressPercent: entry.progress,
          note: draft.note.trim(),
        });
        savedCheckinsCount += 1;
      }

      const selectedPlan = activePlans.find((p) => p.id === selectedPlanId);
      if (selectedPlan) {
        const nextMs = milestones
          .filter((m) => m.planId === selectedPlan.id && !m.isCompleted)
          .sort((a, b) => a.order - b.order)[0];
        const nextTask = tasks.find(
          (t) => t.planId === selectedPlan.id && !t.isCompleted && !t.isRecurring
        );
        const linkedCourse = courses.find(
          (c) => c.goalPlanId === selectedPlan.id && c.status === 'active'
        );

        const targetTitle =
          nextMs?.title ??
          nextTask?.title ??
          (linkedCourse ? `${linkedCourse.title} (${linkedCourse.completedUnits + 1}/${linkedCourse.totalUnits})` : undefined);

        if (targetTitle) {
          const nowIso = new Date().toISOString();
          let taskToPin: LifeTask;
          const matchingTask =
            nextTask ??
            tasks.find(
              (t) =>
                t.planId === selectedPlan.id &&
                !t.isCompleted &&
                nextMs &&
                t.milestoneId === nextMs.id
            );

          if (matchingTask) {
            taskToPin = {
              ...matchingTask,
              dueDate: tomorrowStr,
              scheduledTime: selectedSlot,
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
              scheduledTime: selectedSlot,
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
      toast.success(
        savedCheckinsCount > 0
          ? `أتممت المراجعة الأسبوعية وحُفظت ${savedCheckinsCount} تحديثات للأهداف`
          : 'أتممت المراجعة الأسبوعية — أسبوع مبارك بإذن الله'
      );
      forceClose();
    } finally {
      setSubmitting(false);
    }
  };

  const footer = (
    <div className="flex items-center justify-between gap-2 w-full">
      <button
        type="button"
        onClick={() =>
          step === 1 ? requestClose() : setStep((s) => (s - 1) as ReviewStep)
        }
        className="min-h-11 px-4 rounded-xl text-xs font-bold text-text-muted hover:text-text-primary inline-flex items-center gap-1 cursor-pointer"
      >
        {step > 1 && <ChevronRight className="size-4" strokeWidth={1.75} />}
        <span>{step === 1 ? 'إغلاق' : 'السابق'}</span>
      </button>

      <div className="flex items-center gap-1.5" aria-hidden="true">
        {([1, 2, 3, 4] as const).map((n) => (
          <span
            key={n}
            className={cn(
              'h-1.5 rounded-full transition-all',
              step === n ? 'w-5 bg-space-primary' : 'w-1.5 bg-border-strong'
            )}
          />
        ))}
      </div>

      {step < 4 ? (
        <button
          type="button"
          onClick={() => setStep((s) => (s + 1) as ReviewStep)}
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
    <>
      <ResponsiveOverlay
        open={open}
        onOpenChange={(next) => {
          if (!next) requestClose();
        }}
        kind="form"
        desktopClassName="max-w-xl"
        title={`المراجعة الأسبوعية الموجهة (${step}/4)`}
        description="وقفة هادئة تراجع فيها أهدافك وتضبط بوصلتك للأسبوع الجديد"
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
              <p className="text-sm text-text-secondary leading-relaxed m-0">
                ملخص إنجازك في آخر 7 أيام — كل خطوة هادئة تصنع فارقاً تراكمياً.
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-border-subtle py-4 border-y border-border-subtle text-center">
                <div className="space-y-1 px-2 py-2 sm:py-0">
                  <NumberFlow
                    value={completedMs7d}
                    locales="en-US"
                    className="font-mono tabular-nums text-2xl sm:text-3xl font-black text-text-primary block"
                  />
                  <span className="text-[11px] font-medium text-text-muted block">محطات منجزة</span>
                </div>
                <div className="space-y-1 px-2 py-2 sm:py-0">
                  <NumberFlow
                    value={completedTasks7d}
                    locales="en-US"
                    className="font-mono tabular-nums text-2xl sm:text-3xl font-black text-text-primary block"
                  />
                  <span className="text-[11px] font-medium text-text-muted block">مهام مكتملة</span>
                </div>
                <div className="space-y-1 px-2 py-2 sm:py-0">
                  <NumberFlow
                    value={learningUnits7d}
                    locales="en-US"
                    className="font-mono tabular-nums text-2xl sm:text-3xl font-black text-text-primary block"
                  />
                  <span className="text-[11px] font-medium text-text-muted block">وحدات تعلم</span>
                </div>
                <div className="space-y-1 px-2 py-2 sm:py-0">
                  <span className="font-mono tabular-nums text-2xl sm:text-3xl font-black text-text-primary block">
                    {formatFocusDuration(focusMinutes7d)}
                  </span>
                  <span className="text-[11px] font-medium text-text-muted block">تركيز الأسبوع</span>
                </div>
              </div>

              {activeEntries.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-black text-text-secondary">حالة الأهداف النشطة</div>
                  <div className="divide-y divide-border-subtle border-y border-border-subtle">
                    {activeEntries.map((entry) => (
                      <div
                        key={entry.plan.id}
                        className="py-2.5 flex items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="text-xs sm:text-sm font-bold text-text-primary truncate">
                            {entry.plan.title}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-text-muted">
                            <span>{entry.activity.label}</span>
                            <span>·</span>
                            <span className="font-mono tabular-nums font-bold text-text-secondary">
                              {entry.progress}%
                            </span>
                          </div>
                        </div>
                        <GoalHealthBadge status={entry.autoHealth} compact />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="review-step-2"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
              className="space-y-3.5 font-['Tajawal'] text-right"
            >
              <p className="text-xs sm:text-sm text-text-secondary m-0">
                حدّث حالة كل هدف نشط بسطر سريع — تُحفظ التحديثات التي عدّلتها أو كتبت فيها فقط.
              </p>

              {activeEntries.length === 0 ? (
                <p className="text-xs text-text-muted text-center py-6">
                  لا توجد أهداف نشطة حالياً للتحديث.
                </p>
              ) : (
                <div className="space-y-3">
                  {activeEntries.map((entry) => {
                    const draft = getDraft(entry);
                    const spaceMeta = PLAN_SPACE_META[entry.primarySpace];
                    const mt = entry.manualTarget;
                    return (
                      <div
                        key={entry.plan.id}
                        className="rounded-2xl border border-border-default bg-bg-subtle/45 p-3.5 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold',
                                  spaceMeta.badgeClass
                                )}
                              >
                                {spaceMeta.label}
                              </span>
                              {entry.needsCheckin && (
                                <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                  يحتاج تحديث
                                </span>
                              )}
                            </div>
                            <div className="text-xs sm:text-sm font-black text-text-primary truncate">
                              {entry.plan.title}
                            </div>
                          </div>
                          <span className="font-mono tabular-nums text-xs font-black text-text-primary shrink-0">
                            {entry.progress}%
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {HEALTH_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                updateDraft(entry.plan.id, entry, {
                                  healthStatus: opt.id,
                                  touched: true,
                                })
                              }
                              className={cn(
                                'min-h-8.5 px-2.5 rounded-full border text-[11px] font-bold cursor-pointer transition-colors',
                                draft.healthStatus === opt.id
                                  ? opt.activeClass
                                  : 'border-border-default bg-bg-surface text-text-muted hover:text-text-primary'
                              )}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>

                        {mt && (
                          <div className="flex items-center justify-between gap-2 rounded-xl bg-bg-surface border border-border-subtle px-2.5 py-1.5 text-[11px]">
                            <span className="text-text-secondary truncate font-bold">
                              {mt.target.title}:{' '}
                              <span className="font-mono tabular-nums text-text-primary">
                                {Math.round(mt.resolved.current).toLocaleString('en-US')} /{' '}
                                {Math.round(mt.resolved.target).toLocaleString('en-US')}{' '}
                                {mt.target.kind === 'currency' ? mt.target.currency || 'ج.م' : mt.target.unit || ''}
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleBumpTarget(mt.target)}
                              className="min-h-7 px-2 rounded-lg border border-border-default bg-bg-subtle hover:border-space-border text-[10.5px] font-mono font-bold text-text-primary inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
                            >
                              <Plus className="size-3" />
                              <span>{mt.target.kind === 'currency' ? '100' : '1'}</span>
                            </button>
                          </div>
                        )}

                        <input
                          type="text"
                          value={draft.note}
                          onChange={(e) =>
                            updateDraft(entry.plan.id, entry, {
                              note: e.target.value,
                              touched: true,
                            })
                          }
                          placeholder="ما أبرز إنجاز أو عائق هذا الأسبوع؟"
                          className="w-full min-h-10 px-3 rounded-xl bg-bg-surface border border-border-default text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-space-primary"
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              {activeQuarterPlans.length < 3 && pausedAmbitions.length > 0 && (
                <div className="rounded-2xl border border-dashed border-border-strong bg-bg-subtle/35 p-3 space-y-2">
                  <div className="text-[11px] font-black text-text-secondary">
                    من بنك الطموحات (متاح خانة في الدورة الحالية)
                  </div>
                  <div className="space-y-1.5">
                    {pausedAmbitions.map((amb) => (
                      <div
                        key={amb.id}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="truncate font-bold text-text-primary">{amb.title}</span>
                        <button
                          type="button"
                          onClick={() => void handleActivateAmbition(amb)}
                          className="min-h-8 px-2.5 rounded-lg bg-space-soft text-space-text text-[11px] font-bold shrink-0 cursor-pointer hover:bg-space-primary hover:text-space-primary-fg transition-colors"
                        >
                          تفعيل للدورة
                        </button>
                      </div>
                    ))}
                  </div>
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
              <div className="flex items-center justify-between text-xs pb-2 border-b border-border-subtle">
                <span className="font-bold text-text-secondary">توازن التركيز</span>
                <span className="font-mono tabular-nums font-bold text-text-muted">
                  خطط نشطة: {activePlans.length}/3 · دورات نشطة: {activeCourses.length}/2
                </span>
              </div>

              {(activePlans.length > 3 || activeCourses.length > 2) && (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 flex items-start gap-2 text-[11.5px] font-bold text-amber-800 dark:text-amber-300">
                  <AlertCircle className="size-4 shrink-0 mt-0.5" />
                  <span>
                    تركيزك مفتوح على أكثر من الحد الموصى به (3 خطط أو دورتين) — جرب إيقاف خطة مؤقتاً لمنع التشتت.
                  </span>
                </div>
              )}

              {openPlans.length === 0 && courses.length === 0 ? (
                <p className="text-xs text-text-muted text-center py-6">
                  لا توجد خطط أو دورات مفتوحة حالياً.
                </p>
              ) : (
                <div className="divide-y divide-border-subtle">
                  {openPlans.map((plan) => {
                    const isActive = plan.status === 'active';
                    return (
                      <div key={plan.id} className="flex items-center justify-between gap-3 py-2.5">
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
                      <div key={course.id} className="flex items-center justify-between gap-3 py-2.5">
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

          {step === 4 && (
            <motion.div
              key="review-step-4"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
              className="space-y-4 font-['Tajawal'] text-right"
            >
              <p className="text-xs sm:text-sm text-text-secondary leading-relaxed m-0">
                اختر خطوة واحدة فقط لتثبيتها في يوم بكرة:
              </p>

              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-text-muted">
                  <Clock className="size-3.5" />
                  <span>الوقت المفضل لبكرة</span>
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {TIME_SLOTS.map((slot) => (
                    <button
                      key={slot.value}
                      type="button"
                      onClick={() => setSelectedSlot(slot.value)}
                      className={cn(
                        'min-h-10 rounded-xl border text-[11px] font-bold cursor-pointer transition-colors px-2',
                        selectedSlot === slot.value
                          ? 'border-space-border bg-space-soft text-space-text'
                          : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary'
                      )}
                    >
                      {slot.label}
                    </button>
                  ))}
                </div>
              </div>

              {activePlans.length === 0 ? (
                <p className="text-xs text-text-muted text-center py-6">
                  فعّل خطة نشطة لتختار خطوتك القادمة منها.
                </p>
              ) : (
                <div className="divide-y divide-border-subtle border-y border-border-subtle">
                  {activePlans.map((plan) => {
                    const stepLabel = getNextLaunchLabel(plan.id);
                    const selected = selectedPlanId === plan.id;
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => setSelectedPlanId(selected ? null : plan.id)}
                        className="w-full min-h-14 py-3 flex items-center justify-between gap-3 text-right cursor-pointer"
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

      <ConfirmOverlay
        open={discardOpen}
        tone="warning"
        title="تجاهل ملاحظات المراجعة؟"
        description="لديك تحديثات أو ملاحظات لم يتم حفظها بعد في هذه المراجعة الأسبوعية."
        confirmLabel="تجاهل"
        cancelLabel="متابعة المراجعة"
        onConfirm={forceClose}
        onCancel={() => setDiscardOpen(false)}
      />
    </>
  );
};
