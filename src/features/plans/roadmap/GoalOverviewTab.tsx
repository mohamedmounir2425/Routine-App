import React, { useMemo, useState } from 'react';
import NumberFlow from '@number-flow/react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  FolderKanban,
  GanttChartSquare,
  GraduationCap,
  ListChecks,
  PenLine,
  Play,
  Plus,
  Send,
  Target,
  Trash2,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  GoalCheckin,
  GoalHealthStatus,
  GoalPlan,
  GoalTarget,
  LearningItem,
  LifeTask,
  PlanMilestone,
} from '../../../types';
import type { PlanNextStep } from '../../../db/goalPlanQueries';
import type {
  PlanWeeklyRhythmSummary,
  TargetLiveProgress,
} from '../../../db/goalCrossSpaceBridge';
import { deleteGoalCheckin, saveGoalCheckin } from '../../../db/goalTargetsQueries';
import { getUnitLabelAr } from '../../../db/learningPacingStore';
import { ConfirmOverlay } from '../../../components/ui/ResponsiveOverlay';
import { cn } from '../../../lib/utils';
import { GoalHealthBadge } from '../components/GoalHealthBadge';
import { GoalTargetRow } from '../components/GoalTargetRow';

export interface GoalOverviewTabProps {
  plan: GoalPlan;
  progress: number;
  health: GoalHealthStatus | null;
  rhythm: PlanWeeklyRhythmSummary;
  targets: Array<{ target: GoalTarget; resolved: TargetLiveProgress }>;
  checkins: GoalCheckin[];
  milestones: PlanMilestone[];
  tasks: LifeTask[];
  courses: LearningItem[];
  nextStep: PlanNextStep;
  todayStr: string;
  readOnly: boolean;
  onEditPlan: () => void;
  onAddTarget: () => void;
  onEditTarget: (target: GoalTarget) => void;
  onIncrementTarget?: (target: GoalTarget, delta: number) => Promise<void>;
  onSaveCheckin?: (input: {
    healthStatus: GoalHealthStatus;
    progressPercent: number;
    note: string;
  }) => Promise<void>;
  onDeleteCheckin?: (checkinId: string) => Promise<void>;
  onStartNextFocus: (mode: 'focus' | 'log') => void;
  onOpenCourseProof: (course: LearningItem) => void;
  onSwitchTab: (tab: 'execution' | 'timeline') => void;
  onChanged: () => void;
}

const HORIZON_LABEL: Record<string, string> = {
  quarter: 'الدورة الحالية',
  year: 'هدف سنوي',
  ambition: 'بنك الطموحات',
};

const CHECKIN_KIND_META: Record<GoalCheckin['kind'], { label: string; badgeClass: string }> = {
  checkin: {
    label: 'تحديث حالة',
    badgeClass: 'bg-[var(--pl-accent-soft)] text-[var(--pl-accent)]',
  },
  focus: {
    label: 'جلسة تركيز',
    badgeClass: 'bg-info-soft text-info-text',
  },
  proof: {
    label: 'إثبات إنجاز',
    badgeClass: 'bg-success-soft text-success-text',
  },
};

function formatHoursShort(minutes: number): string {
  const hrs = minutes / 60;
  if (hrs === 0) return '0';
  return Number.isInteger(hrs) ? String(hrs) : hrs.toFixed(1);
}

function getNextActionSummary(
  nextStep: PlanNextStep,
  targets: Array<{ target: GoalTarget; resolved: TargetLiveProgress }>
): { label: string; title: string } | null {
  if (nextStep?.kind === 'milestone') {
    return { label: 'المحطة القادمة', title: nextStep.milestone.title };
  }
  if (nextStep?.kind === 'task') {
    return { label: 'المهمة القادمة', title: nextStep.task.title };
  }
  if (nextStep?.kind === 'learning') {
    return {
      label: 'الدرس القادم',
      title: `${nextStep.item.title} (${getUnitLabelAr(nextStep.item.unitLabel)} #${nextStep.item.completedUnits + 1})`,
    };
  }
  if (nextStep?.kind === 'financial') {
    return {
      label: 'هدف الادخار',
      title: `${Math.round(nextStep.meta.currentAmount).toLocaleString('en-US')} / ${Math.round(nextStep.meta.targetAmount).toLocaleString('en-US')} ${nextStep.meta.currency}`,
    };
  }
  const openTarget = targets.find((t) => t.resolved.percent < 100);
  if (openTarget) {
    return { label: 'المقياس المفتوح', title: openTarget.target.title };
  }
  return null;
}

export const GoalOverviewTab: React.FC<GoalOverviewTabProps> = ({
  plan,
  progress,
  health,
  rhythm,
  targets,
  checkins,
  milestones,
  tasks,
  courses,
  nextStep,
  todayStr,
  readOnly,
  onEditPlan,
  onAddTarget,
  onEditTarget,
  onIncrementTarget,
  onSaveCheckin,
  onDeleteCheckin,
  onStartNextFocus,
  onOpenCourseProof,
  onSwitchTab,
  onChanged,
}) => {
  const [noteText, setNoteText] = useState('');
  const [selectedHealth, setSelectedHealth] = useState<GoalHealthStatus>(health ?? 'on_track');
  const [savingCheckin, setSavingCheckin] = useState(false);
  const [showAllCheckins, setShowAllCheckins] = useState(false);
  const [deleteCheckinTarget, setDeleteCheckinTarget] = useState<GoalCheckin | null>(null);

  const visibleCheckins = useMemo(
    () => (showAllCheckins ? checkins : checkins.slice(0, 10)),
    [checkins, showAllCheckins]
  );

  const nextSummary = useMemo(
    () => getNextActionSummary(nextStep, targets),
    [nextStep, targets]
  );

  const linkedProjectTargets = useMemo(
    () => targets.filter((t) => t.target.kind === 'linked_project'),
    [targets]
  );
  const linkedVaultTargets = useMemo(
    () => targets.filter((t) => t.target.kind === 'currency' && Boolean(t.target.linkedVaultId)),
    [targets]
  );
  const linkedLearningTargets = useMemo(
    () => targets.filter((t) => t.target.kind === 'linked_learning'),
    [targets]
  );

  const hasCrossSpaceLinks =
    linkedProjectTargets.length > 0 ||
    linkedVaultTargets.length > 0 ||
    linkedLearningTargets.length > 0 ||
    courses.length > 0;

  const doneMilestones = milestones.filter((m) => m.isCompleted).length;
  const doneTasks = tasks.filter((t) => t.isCompleted).length;

  const handleAddCheckin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || savingCheckin) return;
    const clean = noteText.trim();
    if (!clean) {
      toast.error('اكتب سطراً عن التقدم أو العائق الحالي');
      return;
    }
    setSavingCheckin(true);
    try {
      if (onSaveCheckin) {
        await onSaveCheckin({
          healthStatus: selectedHealth,
          progressPercent: progress,
          note: clean,
        });
      } else {
        await saveGoalCheckin({
          planId: plan.id,
          logDate: todayStr,
          kind: 'checkin',
          healthStatus: selectedHealth,
          progressPercent: progress,
          note: clean,
        });
      }
      setNoteText('');
      if (!onSaveCheckin) toast.success('تم تسجيل التحديث');
      onChanged();
    } finally {
      setSavingCheckin(false);
    }
  };

  const handleDeleteCheckinConfirmed = async () => {
    if (!deleteCheckinTarget) return;
    if (onDeleteCheckin) {
      await onDeleteCheckin(deleteCheckinTarget.id);
    } else {
      await deleteGoalCheckin(deleteCheckinTarget.id);
      toast('تم حذف التحديث من السجل');
    }
    setDeleteCheckinTarget(null);
    onChanged();
  };

  return (
    <div dir="rtl" className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start font-['Tajawal']">
      {/* ================= MAIN COLUMN (lg:col-span-8) ================= */}
      <div className="lg:col-span-8 space-y-4 min-w-0">
        {/* 1. Why & Context Card */}
        <section className="rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] p-4 sm:p-5 shadow-[var(--pl-shadow-card)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-black text-[var(--pl-text-primary)] m-0">الرؤية والسياق</h2>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
              {plan.horizon && (
                <span className="rounded-full bg-[var(--pl-bg-subtle)] border border-[var(--pl-border)] px-2.5 py-0.5 text-[var(--pl-text-secondary)]">
                  {HORIZON_LABEL[plan.horizon] ?? plan.horizon}
                </span>
              )}
              {plan.cycleLabel && (
                <span className="rounded-full bg-[var(--pl-accent-soft)] px-2.5 py-0.5 text-[var(--pl-accent)]">
                  {plan.cycleLabel}
                </span>
              )}
              {(plan.startDate || plan.targetDate) && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--pl-bg-subtle)] px-2.5 py-0.5 text-[var(--pl-text-muted)] font-mono tabular-nums">
                  <Calendar className="size-3" />
                  <span>
                    {plan.startDate || '—'} → {plan.targetDate || '—'}
                  </span>
                </span>
              )}
              {plan.weeklyTargetMinutes ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--pl-bg-subtle)] px-2.5 py-0.5 text-[var(--pl-text-muted)] font-mono tabular-nums">
                  <Clock className="size-3" />
                  <span>{formatHoursShort(plan.weeklyTargetMinutes)} س/أسبوع</span>
                </span>
              ) : null}
            </div>
          </div>

          {plan.whyStatement ? (
            <blockquote className="m-0 rounded-xl border-s-4 border-[var(--pl-accent)] bg-[var(--pl-accent-soft)]/50 px-4 py-3 text-sm font-bold leading-relaxed text-[var(--pl-text-primary)]">
              {plan.whyStatement}
            </blockquote>
          ) : !readOnly ? (
            <button
              type="button"
              onClick={onEditPlan}
              className="w-full min-h-10 rounded-xl border border-dashed border-[var(--pl-border-strong)] bg-[var(--pl-bg-subtle)]/50 px-3 text-xs font-bold text-[var(--pl-text-muted)] hover:text-[var(--pl-accent)] hover:border-[var(--pl-accent-border)] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Plus className="size-3.5" />
              <span>أضف الدافع وراء هذا الهدف (لماذا يهمك الآن؟)</span>
            </button>
          ) : null}

          {plan.description && plan.description.trim() !== (plan.whyStatement ?? '').trim() && (
            <p className="text-xs sm:text-sm leading-relaxed text-[var(--pl-text-secondary)] m-0">
              {plan.description}
            </p>
          )}
        </section>

        {/* 2. Live Goal Targets */}
        <section className="rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] p-4 sm:p-5 shadow-[var(--pl-shadow-card)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Target className="size-4 text-[var(--pl-accent)]" />
              <h2 className="text-sm font-black text-[var(--pl-text-primary)] m-0">
                المقاييس الحية{' '}
                <span className="font-mono tabular-nums text-xs font-bold text-[var(--pl-text-muted)]">
                  ({targets.length})
                </span>
              </h2>
            </div>

            {!readOnly && (
              <button
                type="button"
                onClick={onAddTarget}
                className="min-h-9 px-3 rounded-xl bg-[var(--pl-accent-soft)] hover:bg-[var(--pl-accent)] text-[var(--pl-accent)] hover:text-[var(--pl-accent-fg)] border border-[var(--pl-accent-border)] text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Plus className="size-3.5" />
                <span>إضافة مقياس</span>
              </button>
            )}
          </div>

          {targets.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--pl-border-strong)] bg-[var(--pl-bg-subtle)]/40 p-6 text-center space-y-2.5">
              <p className="text-xs font-bold text-[var(--pl-text-secondary)] m-0">
                لا توجد مقاييس نجاح مضافة بعد
              </p>
              <p className="text-[11px] text-[var(--pl-text-muted)] m-0 max-w-md mx-auto">
                يمكنك تتبّع هدفك عبر 5 أنواع: رقمي، مالي (خزنة)، مشروع عمل أو منزل، دورة/كتاب، أو إشارة عادة تلقائية.
              </p>
              {!readOnly && (
                <button
                  type="button"
                  onClick={onAddTarget}
                  className="min-h-10 px-4 rounded-xl bg-[var(--pl-accent)] text-[var(--pl-accent-fg)] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="size-4" />
                  <span>إضافة أول مقياس</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {targets.map((item) => (
                <GoalTargetRow
                  key={item.target.id}
                  target={item.target}
                  resolved={item.resolved}
                  readOnly={readOnly}
                  onIncrement={onIncrementTarget}
                  onEdit={readOnly ? undefined : onEditTarget}
                  onUpdated={onChanged}
                />
              ))}
            </div>
          )}
        </section>

        {/* 3. Check-ins & Proof History Timeline */}
        <section className="rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] p-4 sm:p-5 shadow-[var(--pl-shadow-card)] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-black text-[var(--pl-text-primary)] m-0">
              سجل التحديثات والإنجازات{' '}
              <span className="font-mono tabular-nums text-xs font-bold text-[var(--pl-text-muted)]">
                ({checkins.length})
              </span>
            </h2>
          </div>

          {!readOnly && (
            <form
              onSubmit={(e) => void handleAddCheckin(e)}
              className="rounded-xl border border-[var(--pl-border)] bg-[var(--pl-bg-subtle)]/55 p-3 space-y-2.5"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'on_track', label: 'على المسار', activeClass: 'bg-[var(--pl-on-track-soft)] text-[var(--pl-on-track)] border-[var(--pl-on-track)]/40' },
                    { id: 'at_risk', label: 'يحتاج انتباه', activeClass: 'bg-[var(--pl-at-risk-soft)] text-[var(--pl-at-risk)] border-[var(--pl-at-risk)]/40' },
                    { id: 'off_track', label: 'متأخر', activeClass: 'bg-[var(--pl-off-track-soft)] text-[var(--pl-off-track)] border-[var(--pl-off-track)]/40' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedHealth(opt.id)}
                    className={cn(
                      'min-h-8 px-2.5 rounded-full border text-[11px] font-bold cursor-pointer transition-colors',
                      selectedHealth === opt.id
                        ? opt.activeClass
                        : 'border-[var(--pl-border)] bg-[var(--pl-bg-surface)] text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)]'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="ما أبرز إنجاز أو عائق في هذا الهدف حالياً؟"
                  className="flex-1 min-w-0 min-h-10 px-3 rounded-xl bg-[var(--pl-bg-surface)] border border-[var(--pl-border)] text-xs text-[var(--pl-text-primary)] placeholder:text-[var(--pl-text-muted)] focus:outline-none focus:border-[var(--pl-accent)]"
                />
                <button
                  type="submit"
                  disabled={savingCheckin || !noteText.trim()}
                  className="min-h-10 px-3.5 rounded-xl bg-[var(--pl-accent)] hover:bg-[var(--pl-accent-hover)] text-[var(--pl-accent-fg)] text-xs font-black inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Send className="size-3.5" />
                  <span className="hidden sm:inline">حفظ التحديث</span>
                </button>
              </div>
            </form>
          )}

          {visibleCheckins.length === 0 ? (
            <p className="text-xs text-[var(--pl-text-muted)] text-center py-4 m-0">
              لا توجد تحديثات مسجلة بعد — سجّل أول متابعة أسبوعية أو جلسة تركيز.
            </p>
          ) : (
            <div className="space-y-2">
              {visibleCheckins.map((entry) => {
                const kindMeta = CHECKIN_KIND_META[entry.kind] ?? CHECKIN_KIND_META.checkin;
                return (
                  <div
                    key={entry.id}
                    className="rounded-xl border border-[var(--pl-border)] bg-[var(--pl-bg-subtle)]/35 px-3.5 py-2.5 flex items-start justify-between gap-2.5"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={cn('rounded-md px-2 py-0.5 text-[10px] font-bold', kindMeta.badgeClass)}>
                          {kindMeta.label}
                        </span>
                        {entry.healthStatus && (
                          <GoalHealthBadge status={entry.healthStatus} compact />
                        )}
                        <span className="text-[10.5px] font-mono tabular-nums text-[var(--pl-text-muted)]">
                          {entry.logDate}
                        </span>
                        {entry.durationMinutes ? (
                          <span className="text-[10.5px] font-mono tabular-nums font-bold text-[var(--pl-text-secondary)]">
                            {entry.durationMinutes} د
                          </span>
                        ) : null}
                        {typeof entry.progressPercent === 'number' && (
                          <span className="text-[10.5px] font-mono tabular-nums font-bold text-[var(--pl-text-muted)]">
                            {entry.progressPercent}%
                          </span>
                        )}
                      </div>
                      {entry.stepTitle && (
                        <div className="text-xs font-bold text-[var(--pl-text-primary)]">
                          {entry.stepTitle}
                        </div>
                      )}
                      {entry.note && (
                        <p className="text-xs text-[var(--pl-text-secondary)] leading-relaxed m-0">
                          {entry.note}
                        </p>
                      )}
                    </div>

                    {!readOnly && (
                      <button
                        type="button"
                        aria-label="حذف التحديث"
                        onClick={() => setDeleteCheckinTarget(entry)}
                        className="grid size-7.5 place-items-center rounded-lg text-[var(--pl-text-muted)] hover:text-danger-text hover:bg-danger-soft shrink-0 cursor-pointer"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}

              {checkins.length > 10 && (
                <button
                  type="button"
                  onClick={() => setShowAllCheckins((v) => !v)}
                  className="w-full min-h-9 rounded-xl border border-[var(--pl-border)] bg-[var(--pl-bg-subtle)]/50 text-xs font-bold text-[var(--pl-text-secondary)] hover:text-[var(--pl-text-primary)] cursor-pointer"
                >
                  {showAllCheckins ? 'عرض آخر 10 تحديثات فقط' : `عرض الكل (${checkins.length})`}
                </button>
              )}
            </div>
          )}
        </section>
      </div>

      {/* ================= SIDE COLUMN (lg:col-span-4) ================= */}
      <div className="lg:col-span-4 space-y-4 min-w-0">
        {/* 1. Next Strategic Action */}
        <section className="rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] p-4 shadow-[var(--pl-shadow-card)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black text-[var(--pl-text-primary)]">الخطوة القادمة</span>
            <GoalHealthBadge status={health} compact />
          </div>

          {nextSummary ? (
            <div className="space-y-1">
              <span className="text-[10.5px] font-bold text-[var(--pl-accent)] block">
                {nextSummary.label}
              </span>
              <p className="text-sm font-black text-[var(--pl-text-primary)] leading-snug m-0">
                {nextSummary.title}
              </p>
            </div>
          ) : (
            <p className="text-xs text-[var(--pl-text-muted)] m-0">
              كل الخطوات الحالية مكتملة أو لم تُضف بعد.
            </p>
          )}

          {!readOnly && (
            <div className="flex flex-col sm:flex-row lg:flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={() => onStartNextFocus('focus')}
                className="w-full min-h-10 px-4 rounded-xl bg-[var(--pl-accent)] hover:bg-[var(--pl-accent-hover)] text-[var(--pl-accent-fg)] text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Play className="size-3.5" />
                <span>ابدأ جلسة تركيز</span>
              </button>
              <button
                type="button"
                onClick={() => onStartNextFocus('log')}
                className="w-full min-h-10 px-4 rounded-xl border border-[var(--pl-border)] bg-[var(--pl-bg-subtle)] hover:border-[var(--pl-accent-border)] text-[var(--pl-text-primary)] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <PenLine className="size-3.5" />
                <span>توثيق إنجاز</span>
              </button>
            </div>
          )}
        </section>

        {/* 2. Execution & Weekly Rhythm Summary */}
        <section className="rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] p-4 shadow-[var(--pl-shadow-card)] space-y-3">
          <span className="text-xs font-black text-[var(--pl-text-primary)] block">ملخص التنفيذ والإيقاع</span>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="text-[var(--pl-text-muted)]">إيقاع الأسبوع</span>
              <span className="font-mono tabular-nums text-[var(--pl-text-primary)]">
                {formatHoursShort(rhythm.loggedMinutes)}
                {rhythm.hasTarget ? ` / ${formatHoursShort(rhythm.targetMinutes)}` : ''} س
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-[var(--pl-bg-subtle)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--pl-accent)] transition-all duration-300"
                style={{
                  width: `${
                    rhythm.hasTarget
                      ? rhythm.percent
                      : Math.min(100, Math.round((rhythm.loggedMinutes / 120) * 100))
                  }%`,
                }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <div className="rounded-xl bg-[var(--pl-bg-subtle)]/70 p-2.5 space-y-0.5">
              <span className="text-[10.5px] font-bold text-[var(--pl-text-muted)] block">المحطات</span>
              <span className="text-sm font-black font-mono tabular-nums text-[var(--pl-text-primary)]">
                {doneMilestones} / {milestones.length}
              </span>
            </div>
            <div className="rounded-xl bg-[var(--pl-bg-subtle)]/70 p-2.5 space-y-0.5">
              <span className="text-[10.5px] font-bold text-[var(--pl-text-muted)] block">المهام</span>
              <span className="text-sm font-black font-mono tabular-nums text-[var(--pl-text-primary)]">
                {doneTasks} / {tasks.length}
              </span>
            </div>
          </div>

          <div className="space-y-1.5 border-t border-[var(--pl-border)] pt-2.5">
            <button
              type="button"
              onClick={() => onSwitchTab('execution')}
              className="w-full min-h-9 px-3 rounded-lg hover:bg-[var(--pl-bg-subtle)] text-xs font-bold text-[var(--pl-accent)] flex items-center justify-between cursor-pointer transition-colors"
            >
              <span className="inline-flex items-center gap-1.5">
                <ListChecks className="size-3.5" />
                <span>فتح خارطة التنفيذ</span>
              </span>
              <ArrowLeft className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onSwitchTab('timeline')}
              className="w-full min-h-9 px-3 rounded-lg hover:bg-[var(--pl-bg-subtle)] text-xs font-bold text-[var(--pl-text-secondary)] hover:text-[var(--pl-text-primary)] flex items-center justify-between cursor-pointer transition-colors"
            >
              <span className="inline-flex items-center gap-1.5">
                <GanttChartSquare className="size-3.5" />
                <span>فتح الجدول الزمني</span>
              </span>
              <ArrowLeft className="size-3.5" />
            </button>
          </div>
        </section>

        {/* 3. Cross-Space Links */}
        {hasCrossSpaceLinks && (
          <section className="rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] p-4 shadow-[var(--pl-shadow-card)] space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-black text-[var(--pl-text-primary)]">
              <CheckCircle2 className="size-4 text-[var(--pl-on-track)]" />
              <span>روابط حية عبر المساحات</span>
            </div>

            <div className="space-y-1.5">
              {linkedProjectTargets.map((item) => (
                <div
                  key={item.target.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[var(--pl-bg-subtle)]/60 px-3 py-2 text-xs"
                >
                  <span className="inline-flex items-center gap-2 min-w-0 font-bold text-[var(--pl-text-primary)]">
                    <FolderKanban className="size-3.5 text-blue-500 shrink-0" />
                    <span className="truncate">{item.resolved.subtitle || item.target.title}</span>
                  </span>
                  <NumberFlow
                    value={item.resolved.percent}
                    suffix="%"
                    locales="en-US"
                    className="font-mono tabular-nums font-bold text-[var(--pl-text-secondary)] shrink-0"
                  />
                </div>
              ))}

              {linkedVaultTargets.map((item) => (
                <div
                  key={item.target.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[var(--pl-bg-subtle)]/60 px-3 py-2 text-xs"
                >
                  <span className="inline-flex items-center gap-2 min-w-0 font-bold text-[var(--pl-text-primary)]">
                    <Wallet className="size-3.5 text-amber-500 shrink-0" />
                    <span className="truncate">{item.resolved.subtitle || item.target.title}</span>
                  </span>
                  <NumberFlow
                    value={item.resolved.percent}
                    suffix="%"
                    locales="en-US"
                    className="font-mono tabular-nums font-bold text-[var(--pl-text-secondary)] shrink-0"
                  />
                </div>
              ))}

              {courses.map((course) => {
                const pct = Math.min(
                  100,
                  Math.round((course.completedUnits / Math.max(1, course.totalUnits)) * 100)
                );
                return (
                  <button
                    key={course.id}
                    type="button"
                    disabled={readOnly}
                    onClick={() => onOpenCourseProof(course)}
                    className="w-full flex items-center justify-between gap-2 rounded-xl bg-[var(--pl-bg-subtle)]/60 hover:bg-[var(--pl-bg-subtle)] px-3 py-2 text-xs text-right cursor-pointer transition-colors disabled:cursor-default"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0 font-bold text-[var(--pl-text-primary)]">
                      <GraduationCap className="size-3.5 text-indigo-500 shrink-0" />
                      <span className="truncate">{course.title}</span>
                    </span>
                    <NumberFlow
                      value={pct}
                      suffix="%"
                      locales="en-US"
                      className="font-mono tabular-nums font-bold text-[var(--pl-text-secondary)] shrink-0"
                    />
                  </button>
                );
              })}

              {linkedLearningTargets
                .filter((lt) => !courses.some((c) => c.id === lt.target.linkedLearningId))
                .map((item) => (
                  <div
                    key={item.target.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-[var(--pl-bg-subtle)]/60 px-3 py-2 text-xs"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0 font-bold text-[var(--pl-text-primary)]">
                      <GraduationCap className="size-3.5 text-indigo-500 shrink-0" />
                      <span className="truncate">{item.resolved.subtitle || item.target.title}</span>
                    </span>
                    <NumberFlow
                      value={item.resolved.percent}
                      suffix="%"
                      locales="en-US"
                      className="font-mono tabular-nums font-bold text-[var(--pl-text-secondary)] shrink-0"
                    />
                  </div>
                ))}
            </div>
          </section>
        )}
      </div>

      <ConfirmOverlay
        open={Boolean(deleteCheckinTarget)}
        tone="danger"
        title="حذف التحديث؟"
        description="سيُحذف هذا السطر من سجل التحديثات فقط دون التأثير على تقدم المقاييس."
        confirmLabel="حذف"
        cancelLabel="تراجع"
        onConfirm={() => void handleDeleteCheckinConfirmed()}
        onCancel={() => setDeleteCheckinTarget(null)}
      />
    </div>
  );
};
