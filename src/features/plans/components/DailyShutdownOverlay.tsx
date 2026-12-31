import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import NumberFlow from '@number-flow/react';
import { CheckCircle, MoonStars } from '@phosphor-icons/react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { toast } from 'sonner';
import { liveQuery } from 'dexie';
import { db } from '../../../db/database';
import { addItemToDayPlan, buildTaskRefKey } from '../../../db/dayPlanQueries';
import { saveTask } from '../../../db/taskQueries';
import { isLowEnergyModeToday, loadPlanProofLogs, saveDailyShutdownLog } from '../../../db/planMetaStore';
import type { PlanNextStep } from '../../../db/goalPlanQueries';
import type { GoalPlan, LifeTask } from '../../../types';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { blurActiveElement } from '../../../hooks/useVisualViewport';
import { addDaysToLocalDate, parseLocalDate } from '../../../utils/dateUtils';
import { sounds } from '../../../utils/audio';
import { cn } from '../../../lib/utils';
import { planCategoryToSpaceId } from '../planCategoryTheme';
import { computeMomentumRings, type HealthRecordSignal, type MomentumRingsSummary } from '../planCockpitEngine';
import { mergeCheckinsIntoProofLogs } from '../planSpaceMeta';
import { CompanionAvatar } from './CompanionAvatar';
import { PlanCategoryIcon } from './PlanCategoryIcon';

interface DailyShutdownOverlayProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  todayStr: string;
  whyAnchor: string;
  rings?: MomentumRingsSummary;
  completedTodayCount?: number;
  unfinishedTasks: LifeTask[];
  activePlans: Array<{ plan: GoalPlan; nextStep: PlanNextStep }>;
  onShutdownComplete?: () => void;
}

function getNextFridayStr(todayStr: string): string {
  const date = parseLocalDate(todayStr);
  const dow = date.getDay(); // 5 = Friday
  const daysUntilFriday = dow === 5 ? 7 : (5 - dow + 7) % 7;
  return addDaysToLocalDate(todayStr, daysUntilFriday);
}

function getCandidateTitle(plan: GoalPlan, nextStep: PlanNextStep): string {
  if (!nextStep) return plan.title;
  if (nextStep.kind === 'milestone') return nextStep.milestone.title;
  if (nextStep.kind === 'task') return nextStep.task.title;
  if (nextStep.kind === 'learning') return `${nextStep.item.title} (${nextStep.item.completedUnits + 1})`;
  return plan.title;
}

export const DailyShutdownOverlay: React.FC<DailyShutdownOverlayProps> = ({
  open,
  onOpenChange,
  todayStr,
  whyAnchor,
  rings,
  completedTodayCount,
  unfinishedTasks,
  activePlans,
  onShutdownComplete,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [handledTaskIds, setHandledTaskIds] = useState<Set<string>>(new Set());
  const [rolledOverCount, setRolledOverCount] = useState(0);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [liveRings, setLiveRings] = useState<MomentumRingsSummary>({
    faithPct: 0,
    careerPct: 0,
    healthPct: 0,
  });
  const [liveCompletedToday, setLiveCompletedToday] = useState(0);

  const tomorrowStr = useMemo(() => addDaysToLocalDate(todayStr, 1), [todayStr]);
  const nextFridayStr = useMemo(() => getNextFridayStr(todayStr), [todayStr]);

  const pinCandidates = useMemo(
    () => activePlans.filter((entry) => entry.nextStep && entry.nextStep.kind !== 'financial'),
    [activePlans]
  );

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setHandledTaskIds(new Set());
    setRolledOverCount(0);
    setSelectedPlanId(pinCandidates[0]?.plan.id ?? null);
    setSubmitting(false);
  }, [open, pinCandidates]);

  useEffect(() => {
    if (!open || (rings !== undefined && completedTodayCount !== undefined)) return;
    const sub = liveQuery(async () => {
      const [
        plans,
        milestones,
        tasks,
        learningLogs,
        prayerLogs,
        azkarLogs,
        wirdLogs,
        quranLogs,
        workoutLogs,
        healthRecords,
        checkins,
      ] = await Promise.all([
        db.plans.toArray(),
        db.planMilestones.toArray(),
        db.tasks.toArray(),
        db.learningLogs.toArray(),
        db.prayerDailyLogs.toArray(),
        db.azkarLogs.toArray(),
        db.wirdLogs.toArray(),
        db.quranLogs.toArray(),
        db.workoutLogs.toArray(),
        db.healthRecords.toArray(),
        db.goalCheckins.toArray(),
      ]);

      const proofLogsToday = mergeCheckinsIntoProofLogs(checkins, loadPlanProofLogs()).filter(
        (p) => p.logDate === todayStr
      );
      const learningLogsToday = learningLogs.filter((l) => l.logDate === todayStr);
      const plansById = new Map<string, GoalPlan>(plans.map((p) => [p.id, p]));

      const healthRecordsToday: HealthRecordSignal[] = [];
      for (const r of healthRecords) {
        if (r.kind === 'occurrence' && r.data.date === todayStr) {
          healthRecordsToday.push({
            kind: 'session_instance',
            data: { date: r.data.date, status: r.data.status },
          });
        } else if (r.kind === 'nutritionLog' && r.data.date === todayStr) {
          healthRecordsToday.push({
            kind: 'nutrition_log',
            data: { date: r.data.date, status: r.data.status },
          });
        }
      }

      const computedRings = computeMomentumRings({
        todayStr,
        lowEnergyMode: isLowEnergyModeToday(todayStr),
        prayerLogsToday: prayerLogs.filter((l) => l.logDate === todayStr),
        azkarLogsToday: azkarLogs.filter((l) => l.date === todayStr),
        wirdLogsToday: wirdLogs.filter((l) => l.logDate === todayStr),
        quranLogsToday: quranLogs.filter((l) => l.logDate === todayStr),
        milestones,
        tasks,
        learningLogsToday,
        workoutLogsToday: workoutLogs.filter((w) => w.completedAt?.slice(0, 10) === todayStr),
        healthRecordsToday,
        proofLogsToday,
        plansById,
      });

      const doneTasksToday = tasks.filter(
        (t) => t.isCompleted && t.completedAt?.slice(0, 10) === todayStr
      ).length;
      const doneMsToday = milestones.filter(
        (m) => m.isCompleted && m.completedAt?.slice(0, 10) === todayStr
      ).length;

      return {
        rings: computedRings,
        completedCount: doneTasksToday + doneMsToday + proofLogsToday.length + learningLogsToday.length,
      };
    }).subscribe({
      next: ({ rings: nextRings, completedCount }) => {
        setLiveRings(nextRings);
        setLiveCompletedToday(completedCount);
      },
    });
    return () => sub.unsubscribe();
  }, [open, todayStr, rings, completedTodayCount]);

  const effectiveRings = rings ?? liveRings;
  const effectiveCompletedCount = completedTodayCount ?? liveCompletedToday;

  const visibleUnfinished = useMemo(
    () => unfinishedTasks.filter((t) => !handledTaskIds.has(t.id)),
    [unfinishedTasks, handledTaskIds]
  );

  const handleRollover = async (
    task: LifeTask,
    target: 'tomorrow' | 'weekend' | 'waiting'
  ) => {
    const nowIso = new Date().toISOString();
    if (target === 'tomorrow') {
      await saveTask({ ...task, dueDate: tomorrowStr, isSomeday: false, updatedAt: nowIso });
      toast(`تم ترحيل «${task.title}» لبكرة بهدوء`);
    } else if (target === 'weekend') {
      await saveTask({ ...task, dueDate: nextFridayStr, isSomeday: false, updatedAt: nowIso });
      toast(`تم ترحيل «${task.title}» للويك إند`);
    } else {
      await saveTask({
        ...task,
        dueDate: undefined,
        isSomeday: true,
        updatedAt: nowIso,
      });
      toast(`تم نقل «${task.title}» لقائمة الانتظار بدون ضغط`);
    }
    setHandledTaskIds((prev) => new Set(prev).add(task.id));
    setRolledOverCount((c) => c + 1);
  };

  const handleClose = () => {
    blurActiveElement();
    onOpenChange(false);
  };

  const handleFinishShutdown = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      let pinnedTitle: string | undefined;
      const selected = pinCandidates.find((entry) => entry.plan.id === selectedPlanId);

      if (selected && selected.nextStep) {
        const { plan, nextStep } = selected;
        const nowIso = new Date().toISOString();
        pinnedTitle = getCandidateTitle(plan, nextStep);

        let taskToPin: LifeTask | null = null;
        if (nextStep.kind === 'task') {
          taskToPin = {
            ...nextStep.task,
            dueDate: tomorrowStr,
            scheduledTime: '06:20',
            isSomeday: false,
            updatedAt: nowIso,
          };
          await saveTask(taskToPin);
        } else {
          const existingPlanTasks = await db.tasks.where('planId').equals(plan.id).toArray();
          const match = existingPlanTasks.find((t) => {
            if (t.isCompleted) return false;
            if (nextStep.kind === 'milestone' && t.milestoneId === nextStep.milestone.id) {
              return true;
            }
            return t.title.trim() === pinnedTitle?.trim();
          });

          if (match) {
            taskToPin = {
              ...match,
              dueDate: tomorrowStr,
              scheduledTime: '06:20',
              isSomeday: false,
              updatedAt: nowIso,
            };
            await saveTask(taskToPin);
          } else {
            taskToPin = {
              id: `task_shutdown_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              spaceId: planCategoryToSpaceId(plan.category),
              title: pinnedTitle,
              dueDate: tomorrowStr,
              scheduledTime: '06:20',
              priority: 'high',
              status: 'TODO',
              isCompleted: false,
              sourceType: 'plan',
              sourceId: plan.id,
              planId: plan.id,
              milestoneId: nextStep.kind === 'milestone' ? nextStep.milestone.id : undefined,
              focusSessions: [],
              createdAt: nowIso,
              updatedAt: nowIso,
            };
            await saveTask(taskToPin);
          }
        }

        if (taskToPin) {
          await addItemToDayPlan(tomorrowStr, {
            refKey: buildTaskRefKey(taskToPin.id),
            sourceType: 'task',
            taskId: taskToPin.id,
            isEssential: true,
          });
        }
      }

      saveDailyShutdownLog({
        date: todayStr,
        completedAt: new Date().toISOString(),
        pinnedTomorrowTitle: pinnedTitle,
        pinnedTomorrowDate: pinnedTitle ? tomorrowStr : undefined,
        rolledOverCount,
      });

      sounds.playRestChime();
      toast.success(
        pinnedTitle
          ? `تم إغلاق اليوم بسلام — أول خطوة لبكرة: «${pinnedTitle}»`
          : 'تم إغلاق اليوم بسلام — تصبح على خير'
      );
      onShutdownComplete?.();
      handleClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={(next) => {
        if (!next) handleClose();
      }}
      kind="form"
      desktopClassName="max-w-xl"
      title="طقس إغلاق اليوم"
      description={`الخطوة ${step} من 3 — دقيقة هادئة قبل نهاية اليوم`}
      icon={
        <div className="size-10 rounded-xl bg-space-soft text-space-text flex items-center justify-center shrink-0">
          <MoonStars className="size-5" weight="duotone" />
        </div>
      }
      footer={
        <div className="flex items-center justify-between gap-2 w-full">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              className="min-h-11 px-4 rounded-xl border border-border-default bg-bg-subtle text-text-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowRight className="size-3.5" strokeWidth={1.75} />
              <span>السابق</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleClose}
              className="min-h-11 px-4 rounded-xl text-xs font-bold text-text-muted hover:text-text-primary cursor-pointer"
            >
              لاحقاً
            </button>
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
              className="min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>التالي</span>
              <ArrowLeft className="size-3.5" strokeWidth={1.75} />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleFinishShutdown()}
              className="min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <MoonStars className="size-4" weight="duotone" />
              <span>إغلاق اليوم</span>
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-4 text-right font-['Tajawal']">
        {/* Slim Step Indicator */}
        <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={cn(
                'h-1 rounded-full transition-colors',
                idx <= step ? 'bg-space-primary' : 'bg-bg-subtle'
              )}
            />
          ))}
        </div>

        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div
              key="shutdown-step-1"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-5 py-1"
            >
              <CompanionAvatar
                compact
                mood="cozy"
                message={
                  effectiveCompletedCount > 0
                    ? `عاش — أنجزت ${effectiveCompletedCount} خطوات النهاردة. خُد نفس وراجع يومك بامتنان.`
                    : 'مش مهم لو اليوم كان هادئ — بكرة فرصة جديدة نبدأ فيها بخطوة صغيرة.'
                }
              />

              <div className="space-y-1.5 border-t border-border-subtle pt-4">
                <span className="text-[11px] font-bold text-text-muted block">تذكير بالسبب (Why)</span>
                <p className="text-base sm:text-lg font-bold text-text-primary leading-relaxed">
                  {whyAnchor}
                </p>
              </div>

              <div className="border-t border-border-subtle pt-4 grid grid-cols-3 gap-3 text-center">
                <div>
                  <span className="block text-[11px] font-medium text-text-muted">إيماني</span>
                  <NumberFlow
                    value={effectiveRings.faithPct}
                    suffix="%"
                    locales="en-US"
                    className="font-mono tabular-nums text-lg font-black text-emerald-600 dark:text-emerald-400"
                  />
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-text-muted">مهني</span>
                  <NumberFlow
                    value={effectiveRings.careerPct}
                    suffix="%"
                    locales="en-US"
                    className="font-mono tabular-nums text-lg font-black text-blue-600 dark:text-blue-400"
                  />
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-text-muted">صحي</span>
                  <NumberFlow
                    value={effectiveRings.healthPct}
                    suffix="%"
                    locales="en-US"
                    className="font-mono tabular-nums text-lg font-black text-cyan-600 dark:text-cyan-400"
                  />
                </div>
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="shutdown-step-2"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-3 py-1"
            >
              <div>
                <h3 className="text-sm font-black text-text-primary">ترحيل بدون ذنب</h3>
                <p className="text-xs text-text-muted">
                  حرّك أي مهمة متبقية بهدوء لمكانها المناسب عشان تنام بدماغ صافية.
                </p>
              </div>

              {visibleUnfinished.length === 0 ? (
                <div className="py-8 text-center space-y-2">
                  <CheckCircle
                    className="size-10 mx-auto text-emerald-600 dark:text-emerald-400"
                    weight="duotone"
                  />
                  <p className="text-sm font-bold text-text-primary">كل مهام الخطط اليوم في مكانها</p>
                  <p className="text-xs text-text-muted">تقدر تكمل لاختيار أول خطوة لبكرة الصبح.</p>
                </div>
              ) : (
                <div className="divide-y divide-border-subtle">
                  {visibleUnfinished.map((task) => (
                    <div key={task.id} className="py-3 space-y-2">
                      <p className="text-xs sm:text-sm font-bold text-text-primary truncate">
                        {task.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleRollover(task, 'tomorrow')}
                          className="min-h-9 px-3 rounded-lg border border-border-default bg-bg-subtle hover:border-space-border hover:text-space-text text-[11px] font-bold text-text-primary cursor-pointer"
                        >
                          لبكرة
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRollover(task, 'weekend')}
                          className="min-h-9 px-3 rounded-lg border border-border-default bg-bg-subtle hover:border-space-border hover:text-space-text text-[11px] font-bold text-text-secondary cursor-pointer"
                        >
                          للويك إند
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRollover(task, 'waiting')}
                          className="min-h-9 px-3 rounded-lg border border-border-default bg-bg-subtle hover:border-space-border hover:text-space-text text-[11px] font-bold text-text-muted cursor-pointer"
                        >
                          للانتظار
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="shutdown-step-3"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-3 py-1"
            >
              <div>
                <h3 className="text-sm font-black text-text-primary">
                  تثبيت أول خطوة لبكرة الصبح (06:20)
                </h3>
                <p className="text-xs text-text-muted">
                  اختار محطة واحدة فقط تتثبت تلقائياً في خطة بكرة (`day_plans`).
                </p>
              </div>

              {pinCandidates.length === 0 ? (
                <p className="text-xs text-text-muted py-6 text-center">
                  لا توجد محطات نشطة حالياً — اضغط «إغلاق اليوم» لإنهاء يومك بسلام.
                </p>
              ) : (
                <div className="space-y-2">
                  {pinCandidates.map(({ plan, nextStep }) => {
                    const selected = selectedPlanId === plan.id;
                    const stepTitle = getCandidateTitle(plan, nextStep);
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => setSelectedPlanId(selected ? null : plan.id)}
                        className={cn(
                          'w-full min-h-14 p-3 rounded-2xl border text-right flex items-center justify-between gap-3 cursor-pointer transition-colors',
                          selected
                            ? 'border-space-primary bg-space-soft/60'
                            : 'border-border-default bg-bg-subtle/60 hover:border-space-border'
                        )}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="size-9 rounded-xl bg-bg-surface text-text-secondary flex items-center justify-center shrink-0">
                            <PlanCategoryIcon category={plan.category} className="size-4.5" />
                          </div>
                          <div className="min-w-0">
                            <span className="block text-[11px] font-medium text-text-muted truncate">
                              {plan.title}
                            </span>
                            <span className="block text-xs sm:text-sm font-bold text-text-primary truncate">
                              {stepTitle}
                            </span>
                          </div>
                        </div>

                        <span
                          className={cn(
                            'size-6 rounded-full border flex items-center justify-center shrink-0 transition-colors',
                            selected
                              ? 'bg-space-primary border-space-primary text-space-primary-fg'
                              : 'border-border-default bg-bg-surface'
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
      </div>
    </ResponsiveOverlay>
  );
};
