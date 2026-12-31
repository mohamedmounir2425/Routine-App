import React, { useEffect, useState } from 'react';
import NumberFlow from '@number-flow/react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { CheckCircle } from '@phosphor-icons/react';
import { toast } from 'sonner';
import { db } from '../../../db/database';
import {
  calculatePlanProgress,
  toggleMilestoneCompletion,
} from '../../../db/goalPlanQueries';
import { logLearningProgress } from '../../../db/learningQueries';
import { addPlanProofLog } from '../../../db/planMetaStore';
import { saveGoalCheckin } from '../../../db/goalTargetsQueries';
import { saveTask, toggleTaskCompletion } from '../../../db/taskQueries';
import type { GoalPlan, LearningItem, LifeTask, PlanMilestone, TaskFocusSession } from '../../../types';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { blurActiveElement } from '../../../hooks/useVisualViewport';
import { celebrateCalmly } from '../../../utils/celebrate';
import { sounds } from '../../../utils/audio';
import { cn } from '../../../lib/utils';
import { planCategoryToSpaceId } from '../planCategoryTheme';

export interface ProofOfWorkTarget {
  plan?: GoalPlan;
  title: string;
  milestone?: PlanMilestone;
  task?: LifeTask;
  course?: LearningItem;
}

interface ProofOfWorkSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: ProofOfWorkTarget | null;
  lowEnergyMode: boolean;
  todayStr: string;
  initialMode?: 'focus' | 'log';
  initialMinutes?: number;
  autoStart?: boolean;
  onCompleted?: (options: { markStepDone: boolean; durationMinutes?: number }) => void | Promise<void>;
}

const DURATION_PRESETS = [10, 25, 45] as const;

async function appendFocusSessionToTask(
  target: ProofOfWorkTarget,
  durationMinutes: number,
  startedAtIso: string,
  endedAtIso: string,
  todayStr: string
): Promise<LifeTask | null> {
  if (!target.plan && !target.task && !target.milestone) return null;

  let linkedTask: LifeTask | undefined = target.task;
  if (!linkedTask && target.milestone && target.plan) {
    const planTasks = await db.tasks.where('planId').equals(target.plan.id).toArray();
    linkedTask = planTasks.find((t) => t.milestoneId === target.milestone?.id);
  }

  const session: TaskFocusSession = {
    id: `sess_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    taskId: linkedTask?.id ?? '',
    startedAt: startedAtIso,
    endedAt: endedAtIso,
    durationMinutes: Math.max(1, durationMinutes),
    createdAt: endedAtIso,
  };

  if (linkedTask) {
    const sessions = Array.isArray(linkedTask.focusSessions)
      ? [...linkedTask.focusSessions, { ...session, taskId: linkedTask.id }]
      : [{ ...session, taskId: linkedTask.id }];
    const actualMinutes = sessions.reduce((sum, s) => sum + (s.durationMinutes || 0), 0);
    const updated: LifeTask = {
      ...linkedTask,
      focusSessions: sessions,
      actualMinutes,
      updatedAt: endedAtIso,
    };
    await saveTask(updated);
    return updated;
  }

  if (!target.plan) return null;

  const newTaskId = `task_focus_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const created: LifeTask = {
    id: newTaskId,
    spaceId: planCategoryToSpaceId(target.plan.category),
    title: target.title,
    dueDate: todayStr,
    priority: 'medium',
    status: 'IN_PROGRESS',
    isCompleted: false,
    sourceType: 'plan',
    sourceId: target.plan.id,
    planId: target.plan.id,
    milestoneId: target.milestone?.id,
    focusSessions: [{ ...session, taskId: newTaskId }],
    actualMinutes: Math.max(1, durationMinutes),
    createdAt: endedAtIso,
    updatedAt: endedAtIso,
  };
  await saveTask(created);
  return created;
}

export const ProofOfWorkSheet: React.FC<ProofOfWorkSheetProps> = ({
  open,
  onOpenChange,
  target,
  lowEnergyMode,
  todayStr,
  initialMode = 'focus',
  initialMinutes,
  autoStart = false,
  onCompleted,
}) => {
  const defaultMinutes = initialMinutes && initialMinutes > 0 ? initialMinutes : lowEnergyMode ? 10 : 25;

  const [mode, setMode] = useState<'focus' | 'log'>(initialMode);
  const [selectedMinutes, setSelectedMinutes] = useState<number>(defaultMinutes);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(defaultMinutes * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [sessionStartIso, setSessionStartIso] = useState<string | null>(null);
  const [markComplete, setMarkComplete] = useState(true);
  const [proofNote, setProofNote] = useState('');
  const [discardOpen, setDiscardOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setSelectedMinutes(defaultMinutes);
    setRemainingSeconds(defaultMinutes * 60);
    setIsRunning(autoStart && initialMode === 'focus');
    setSessionStartIso(autoStart && initialMode === 'focus' ? new Date().toISOString() : null);
    setMarkComplete(true);
    setProofNote('');
    setDiscardOpen(false);
    setSaving(false);
  }, [open, target?.title, defaultMinutes, initialMode, autoStart]);

  useEffect(() => {
    if (!open || mode !== 'focus' || !isRunning || remainingSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          setIsRunning(false);
          sounds.playGoChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, mode, isRunning, remainingSeconds]);

  const totalSeconds = Math.max(60, selectedMinutes * 60);
  const elapsedSeconds = Math.max(0, totalSeconds - remainingSeconds);
  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  const progressPct = Math.min(100, Math.round((elapsedSeconds / totalSeconds) * 100));

  const isDirty = mode === 'log' && proofNote.trim().length > 0;

  const forceClose = () => {
    blurActiveElement();
    setDiscardOpen(false);
    onOpenChange(false);
  };

  const requestClose = () => {
    if (isDirty) setDiscardOpen(true);
    else forceClose();
  };

  const completeTargetEntity = async () => {
    if (!target) return;
    if (target.milestone && !target.milestone.isCompleted) {
      await toggleMilestoneCompletion(target.milestone.id);
    } else if (target.task && !target.task.isCompleted) {
      await toggleTaskCompletion(target.task.id, todayStr);
    } else if (target.course && target.course.completedUnits < target.course.totalUnits) {
      const step =
        target.course.itemType === 'book' || target.course.unitLabel === 'page'
          ? Math.max(5, Math.min(10, target.course.targetDailyUnits || 10))
          : 1;
      await logLearningProgress({
        learningItemId: target.course.id,
        unitsCompleted: step,
        logDate: todayStr,
      });
    }
  };

  const handleFinishFocus = async () => {
    if (!target || saving) return;
    setSaving(true);
    try {
      const endedAtIso = new Date().toISOString();
      const startedAtIso =
        sessionStartIso ?? new Date(Date.now() - Math.max(1, selectedMinutes) * 60_000).toISOString();
      const loggedMinutes = Math.max(1, Math.round(elapsedSeconds / 60) || selectedMinutes);
      const points = Math.max(15, loggedMinutes);

      await appendFocusSessionToTask(target, loggedMinutes, startedAtIso, endedAtIso, todayStr);

      addPlanProofLog({
        planId: target.plan?.id,
        stepTitle: target.title,
        note: `جلسة تركيز موثقة (${loggedMinutes} د)`,
        durationMinutes: loggedMinutes,
        pointsAwarded: points,
        logDate: todayStr,
      });

      if (target.plan?.id) {
        const planProgressBefore = await calculatePlanProgress(target.plan.id);
        await saveGoalCheckin({
          planId: target.plan.id,
          logDate: todayStr,
          kind: 'focus',
          progressPercent: planProgressBefore,
          stepTitle: target.title,
          note: `جلسة تركيز موثقة (${loggedMinutes} د)`,
          durationMinutes: loggedMinutes,
          pointsAwarded: points,
        });
      }

      if (markComplete) {
        await completeTargetEntity();
      }

      const planProgress = target.plan?.id ? await calculatePlanProgress(target.plan.id) : 0;
      if (target.plan && planProgress >= 100) {
        celebrateCalmly('goal');
        sounds.playVictoryFanfare();
        toast.success(`مبارك! اكتملت خطة «${target.plan.title}» (+${points} نقطة)`);
      } else {
        celebrateCalmly('milestone');
        sounds.playGoChime();
        toast.success(`تم توثيق الجلسة (+${points} نقطة)`);
      }

      await onCompleted?.({ markStepDone: markComplete, durationMinutes: loggedMinutes });
      forceClose();
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitProofLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target || saving) return;
    const trimmed = proofNote.trim();
    if (!trimmed) {
      toast.error('اكتب سطراً واحداً عما أنجزته أولاً');
      return;
    }

    setSaving(true);
    try {
      const points = 20;
      addPlanProofLog({
        planId: target.plan?.id,
        stepTitle: target.title,
        note: trimmed,
        pointsAwarded: points,
        logDate: todayStr,
      });

      if (target.plan?.id) {
        const planProgressBefore = await calculatePlanProgress(target.plan.id);
        await saveGoalCheckin({
          planId: target.plan.id,
          logDate: todayStr,
          kind: 'proof',
          progressPercent: planProgressBefore,
          stepTitle: target.title,
          note: trimmed,
          pointsAwarded: points,
        });
      }

      if (markComplete) {
        await completeTargetEntity();
      }

      const planProgress = target.plan?.id ? await calculatePlanProgress(target.plan.id) : 0;
      if (target.plan && planProgress >= 100) {
        celebrateCalmly('goal');
        sounds.playVictoryFanfare();
        toast.success(`مبارك! اكتملت خطة «${target.plan.title}» (+${points} نقطة)`);
      } else {
        celebrateCalmly('milestone');
        sounds.playGoChime();
        toast.success(`تم توثيق الإنجاز (+${points} نقطة)`);
      }

      await onCompleted?.({ markStepDone: markComplete });
      forceClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <ResponsiveOverlay
        open={open}
        onOpenChange={(next) => {
          if (!next) requestClose();
        }}
        kind="form"
        title="إثبات الإنجاز"
        description={
          target
            ? target.plan
              ? `${target.plan.title} · ${target.title}`
              : target.title
            : undefined
        }
        icon={
          <div className="size-10 rounded-xl bg-space-soft text-space-text flex items-center justify-center shrink-0">
            <CheckCircle className="size-5" weight="duotone" />
          </div>
        }
        footer={
          mode === 'focus' ? (
            <div className="flex items-center justify-end gap-2 w-full">
              <button
                type="button"
                onClick={requestClose}
                className="min-h-11 px-4 rounded-xl text-xs font-bold text-text-muted hover:text-text-primary cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleFinishFocus()}
                className="min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black cursor-pointer disabled:opacity-60"
              >
                إنهاء وتوثيق
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-end gap-2 w-full">
              <button
                type="button"
                onClick={requestClose}
                className="min-h-11 px-4 rounded-xl text-xs font-bold text-text-muted hover:text-text-primary cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                form="roadmap-proof-form"
                disabled={saving}
                className="min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black cursor-pointer disabled:opacity-60"
              >
                حفظ الإنجاز
              </button>
            </div>
          )
        }
      >
        <div className="space-y-5 text-right font-['Tajawal']">
          {/* Single clean tab switcher */}
          <div className="inline-flex w-full p-1 rounded-xl bg-bg-subtle border border-border-default">
            <button
              type="button"
              onClick={() => setMode('focus')}
              className={cn(
                'flex-1 min-h-9 rounded-lg text-xs font-bold transition-colors cursor-pointer',
                mode === 'focus'
                  ? 'bg-bg-surface text-text-primary shadow-xs'
                  : 'text-text-muted hover:text-text-primary'
              )}
            >
              جلسة تركيز
            </button>
            <button
              type="button"
              onClick={() => setMode('log')}
              className={cn(
                'flex-1 min-h-9 rounded-lg text-xs font-bold transition-colors cursor-pointer',
                mode === 'log'
                  ? 'bg-bg-surface text-text-primary shadow-xs'
                  : 'text-text-muted hover:text-text-primary'
              )}
            >
              توثيق سريع
            </button>
          </div>

          {mode === 'focus' ? (
            <div className="space-y-4">
              {/* Big centered timer + 3 compact duration pills */}
              <div className="flex flex-col items-center gap-3 py-2">
                <div
                  dir="ltr"
                  className="font-mono tabular-nums text-5xl sm:text-6xl font-black text-text-primary flex items-center"
                >
                  <NumberFlow value={mins} format={{ minimumIntegerDigits: 2 }} locales="en-US" />
                  <span className="px-1 text-text-muted">:</span>
                  <NumberFlow value={secs} format={{ minimumIntegerDigits: 2 }} locales="en-US" />
                </div>

                {/* 3 compact inline duration pills */}
                <div className="flex items-center justify-center gap-1.5">
                  {DURATION_PRESETS.map((preset) => {
                    const active = selectedMinutes === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setSelectedMinutes(preset);
                          setRemainingSeconds(preset * 60);
                          setIsRunning(false);
                          setSessionStartIso(null);
                        }}
                        className={cn(
                          'h-8 px-3 rounded-full text-xs font-bold transition-colors cursor-pointer border',
                          active
                            ? 'bg-space-soft border-space-border text-space-text'
                            : 'bg-bg-subtle border-border-default text-text-muted hover:text-text-primary'
                        )}
                      >
                        <span className="font-mono tabular-nums">{preset}</span> د
                      </button>
                    );
                  })}
                </div>

                <div className="w-full max-w-xs h-1.5 rounded-full bg-bg-subtle overflow-hidden mt-1">
                  <div
                    className="h-full rounded-full bg-space-primary transition-all duration-500"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (!isRunning && !sessionStartIso) {
                        setSessionStartIso(new Date().toISOString());
                      }
                      setIsRunning((r) => !r);
                    }}
                    className="min-h-11 px-5 rounded-xl border border-border-default bg-bg-subtle hover:border-space-border text-text-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {isRunning ? (
                      <>
                        <Pause className="size-4" strokeWidth={1.75} />
                        <span>إيقاف مؤقت</span>
                      </>
                    ) : (
                      <>
                        <Play className="size-4" strokeWidth={1.75} />
                        <span>{elapsedSeconds > 0 ? 'استئناف' : 'ابدأ العد'}</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsRunning(false);
                      setRemainingSeconds(selectedMinutes * 60);
                      setSessionStartIso(null);
                    }}
                    className="min-h-11 px-4 rounded-xl border border-border-default bg-bg-surface text-text-secondary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="size-3.5" strokeWidth={1.75} />
                    <span>إعادة</span>
                  </button>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={markComplete}
                onClick={() => setMarkComplete((v) => !v)}
                className="min-h-11 w-full flex items-center justify-between gap-3 border-t border-border-subtle pt-3 text-right cursor-pointer"
              >
                <span className="text-xs font-bold text-text-secondary">
                  تعليم المحطة كمكتملة عند الإنهاء
                </span>
                <span
                  className={cn(
                    'relative inline-flex h-5.5 w-10 shrink-0 rounded-full border transition-colors',
                    markComplete
                      ? 'bg-space-primary border-space-primary'
                      : 'bg-bg-subtle border-border-default'
                  )}
                >
                  <span
                    className={cn(
                      'pointer-events-none inline-block size-4 rounded-full bg-bg-surface shadow-xs transition-transform my-auto',
                      markComplete ? '-translate-x-4.5' : '-translate-x-0.5'
                    )}
                  />
                </span>
              </button>
            </div>
          ) : (
            <form
              id="roadmap-proof-form"
              onSubmit={(e) => void handleSubmitProofLog(e)}
              className="flex flex-col gap-3 [&>*]:shrink-0"
            >
              <label className="block text-xs font-bold text-text-secondary">
                اكتب سطراً واحداً عما أنجزته
              </label>
              <textarea
                autoFocus
                rows={4}
                value={proofNote}
                onChange={(e) => setProofNote(e.target.value)}
                placeholder="مثال: أنهيت كتابة Controller وجربت الـ Endpoints بنجاح..."
                className="w-full p-3.5 rounded-xl bg-bg-subtle border border-border-default text-text-primary placeholder:text-text-muted text-sm focus:outline-none focus:border-space-primary resize-none"
              />
              <p className="text-[11px] text-text-muted">
                +20 نقطة تُضاف مباشرة لخزنة المكافآت عند الحفظ.
              </p>
            </form>
          )}
        </div>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={discardOpen}
        tone="warning"
        title="تجاهل النص غير المحفوظ؟"
        description="لديك سطر إثبات إنجاز لم يُحفظ بعد."
        confirmLabel="تجاهل"
        cancelLabel="متابعة الكتابة"
        onConfirm={forceClose}
        onCancel={() => setDiscardOpen(false)}
      />
    </>
  );
};
