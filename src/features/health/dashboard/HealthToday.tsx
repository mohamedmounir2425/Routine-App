import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarClock,
  Check,
  ChevronLeft,
  Clock,
  Play,
  SkipForward,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import type { WorkoutOccurrence } from '../../../types/health';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { DatePicker } from '../../../components/ui/date-picker';
import { useHealthRecords } from '../hooks/useHealthRecords';
import {
  adherence,
  changeOccurrence,
  isWorkoutAvailable,
  localToday,
  resolveOccurrencesForDate,
  routineForSession,
} from '../data/trainingRepository';
import { useHealthControllerContext } from '../HealthContext';
import { NutritionCard } from '../nutrition/NutritionSummaryCard';
import { getLocalDateString, parseLocalDate } from '../../../utils/dateUtils';
import { readSavedWorkoutSession } from '../player/usePlayerLogic';
import { ExerciseAnimation } from '../player/components/ExerciseAnimation';

const STATUS_META: Record<
  WorkoutOccurrence['status'],
  { label: string; className: string }
> = {
  pending: {
    label: 'غير مسجلة',
    className: 'border-border-default bg-bg-subtle text-text-secondary',
  },
  completed: {
    label: 'مكتملة',
    className: 'border-success-border bg-success-soft text-success-text',
  },
  partial: {
    label: 'جزئية',
    className: 'border-warning-border bg-warning-soft text-warning-text',
  },
  skipped: {
    label: 'متخطاة',
    className: 'border-border-default bg-bg-subtle text-text-muted',
  },
};

export function HealthToday() {
  const { rows, date, loading, error } = useHealthRecords();
  const health = useHealthControllerContext();
  const [action, setAction] = useState<{ occurrence: WorkoutOccurrence; type: 'defer' | 'skip' }>();
  const [actionError, setActionError] = useState('');
  const [target, setTarget] = useState<string | null>(localToday());
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const plans = rows('plan');
  const runs = rows('run');
  const occurrenceChanges = rows('occurrence');

  const isDatePlannedRest = useMemo(() => {
    return (targetDate: string) => {
      const dow = parseLocalDate(targetDate).getDay();
      return runs.some((r) => {
        const p = plans.find((pl) => pl.id === r.planId);
        return (
          p &&
          !p.archived &&
          !r.endedOn &&
          !r.pauses.some((pause) => !pause.until) &&
          r.restDays?.includes(dow) &&
          (r.startDate ?? r.effectiveFrom) <= targetDate &&
          (!r.endDate || r.endDate >= targetDate)
        );
      });
    };
  }, [plans, runs]);

  const occurrences = useMemo(
    () => resolveOccurrencesForDate(date, plans, runs, occurrenceChanges),
    [date, plans, runs, occurrenceChanges]
  );

  const weekByDay = useMemo(() => {
    const dayNames = ['أحد', 'اثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'];
    const days: Array<{ dateStr: string; dayShort: string; items: WorkoutOccurrence[]; isRest: boolean }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = parseLocalDate(date);
      d.setDate(d.getDate() - i);
      const dateStr = getLocalDateString(d);
      const items = resolveOccurrencesForDate(dateStr, plans, runs, occurrenceChanges);
      days.push({
        dateStr,
        dayShort: dayNames[d.getDay()],
        items,
        isRest: !items.length && isDatePlannedRest(dateStr),
      });
    }
    return days;
  }, [date, plans, runs, occurrenceChanges, isDatePlannedRest]);

  const weekAll = useMemo(() => weekByDay.flatMap((d) => d.items), [weekByDay]);
  const stats = adherence(weekAll);
  const isRest = !occurrences.length && isDatePlannedRest(date);

  const handleSubmitAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!action || busy) return;
    if (action.type === 'defer' && (!target || target < date)) {
      setActionError('اختر تاريخًا اليوم أو بعده');
      return;
    }
    setBusy(true);
    setActionError('');
    try {
      await changeOccurrence(action.occurrence, {
        date: action.type === 'defer' ? target ?? undefined : undefined,
        skip: action.type === 'skip',
        reason: reason.trim() || undefined,
      });
      toast.success(action.type === 'defer' ? 'تم تأجيل الجلسة بنجاح' : 'تم تخطي الجلسة');
      setAction(undefined);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'تعذر الحفظ');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {(error || actionError) && !action && (
        <div
          role="alert"
          className="rounded-2xl border border-danger-border bg-danger-soft px-4 py-3 text-xs font-bold text-danger-text"
        >
          {error || actionError}
        </div>
      )}

      {/* 1. Action-First Today's Sessions */}
      {loading ? (
        <div role="status" className="h-44 w-full animate-pulse rounded-2xl bg-bg-subtle" />
      ) : !occurrences.length ? (
        <section className="rounded-2xl border border-border-default bg-bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <h2 className="text-lg font-black text-text-primary">
                {isRest ? 'يوم راحة مخطط له 🌿' : 'لا توجد جلسات مجدولة اليوم'}
              </h2>
              <p className="text-xs leading-relaxed text-text-muted sm:text-sm">
                {isRest
                  ? 'أيام الراحة لا تؤثر على نسبة الالتزام.'
                  : 'تقدر تبدأ أي جلسة محفوظة في خططك وقت ما تحب.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                to="/health/plans"
                className="bg-[var(--h-primary)] text-[var(--h-on-primary)] transition-all hover:bg-[var(--h-primary-hover)] active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed inline-flex min-h-11 items-center justify-center rounded-xl px-5 text-sm font-black no-underline shadow-xs"
              >
                افتح خططي
              </Link>
              {health.miniRescueRoutine && !isRest && (
                <button
                  type="button"
                  onClick={() => void health.startRoutinePlayback(health.miniRescueRoutine!, { quickMode: true })}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-border-default bg-bg-subtle px-4 text-xs font-bold text-text-secondary transition-colors hover:border-space-border hover:text-space-text"
                >
                  <Zap className="size-4 text-warning-base" />
                  <span>جلسة سريعة</span>
                </button>
              )}
            </div>
          </div>
        </section>
      ) : (
        <div className={`grid gap-4 ${occurrences.length > 1 ? 'sm:grid-cols-2' : 'grid-cols-1'}`}>
          {occurrences.map((o) => {
            const plan = plans.find((p) => p.id === o.planId);
            const session = plan?.sessions.find((s) => s.id === o.sessionId);
            if (!plan || !session) {
              return (
                <div
                  key={o.id}
                  role="alert"
                  className="rounded-2xl border border-warning-border bg-warning-soft p-4 text-xs font-bold text-warning-text"
                >
                  جلسة تشير إلى خطة غير متاحة؛ راجع{' '}
                  <Link to="/health/plans" className="underline">
                    خططك
                  </Link>
                  .
                </div>
              );
            }
            const routine = routineForSession(plan, session, o);
            const actionable = isWorkoutAvailable(
              o,
              runs.find((r) => r.id === o.runId),
              plan
            );
            const savedResume = actionable ? readSavedWorkoutSession(routine) : null;
            const hasMultiSets = session.items.some((i) => i.sets > 1);
            const canOfferQuick = !savedResume && (hasMultiSets || routine.totalEstimatedMinutes >= 8);
            const previewExercises = session.items
              .slice(0, 3)
              .map((item) => health.exercises.find((e) => e.id === item.exerciseId))
              .filter(Boolean);
            const extraCount = Math.max(0, session.items.length - previewExercises.length);
            const meta = savedResume
              ? {
                  label: 'قيد الاستكمال',
                  className: 'border-warning-border bg-warning-soft text-warning-text',
                }
              : STATUS_META[o.status];

            return (
              <section
                key={o.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-border-default bg-bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6"
              >
                <div className="space-y-3">
                  {/* Top Meta Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-text-muted">{plan.name}</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {o.time && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-border-default bg-bg-subtle px-2.5 py-0.5 text-[11px] font-bold text-text-secondary">
                          <Clock className="size-3" />
                          <span>{o.time}</span>
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.className}`}
                      >
                        {o.status === 'completed' && <Check className="size-3" strokeWidth={2.5} />}
                        <span>
                          {meta.label}
                          {o.deferred ? ' · مؤجلة' : ''}
                        </span>
                      </span>
                    </div>
                  </div>

                  {/* Session Title & Preview Thumbnails */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate text-xl font-black text-text-primary sm:text-2xl">
                        {session.name}
                      </h2>
                      <p className="mt-1 text-xs font-medium text-text-muted sm:text-sm">
                        {session.items.length} تمارين · نحو {routine.totalEstimatedMinutes} دقيقة
                      </p>
                    </div>

                    {previewExercises.length > 0 && (
                      <div className="flex shrink-0 items-center -space-x-2 space-x-reverse">
                        {previewExercises.map((ex, i) => (
                          <div
                            key={`${ex!.id}-${i}`}
                            className="size-11 overflow-hidden rounded-xl border-2 border-bg-surface bg-bg-subtle sm:size-12"
                          >
                            <ExerciseAnimation exercise={ex!} thumbnail className="h-full w-full border-0 rounded-none" />
                          </div>
                        ))}
                        {extraCount > 0 && (
                          <span className="grid size-11 place-items-center rounded-xl border-2 border-bg-surface bg-bg-subtle text-xs font-black text-text-secondary sm:size-12">
                            +{extraCount}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {o.reason && (
                    <p className="rounded-xl bg-bg-subtle px-3 py-2 text-xs text-text-secondary">
                      السبب: {o.reason}
                    </p>
                  )}
                </div>

                {/* Action Zone */}
                {actionable && (
                  <div className="space-y-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => void health.startRoutinePlayback(routine)}
                      className="bg-[var(--h-primary)] text-[var(--h-on-primary)] transition-all hover:bg-[var(--h-primary-hover)] active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-5 text-base font-black shadow-xs"
                    >
                      <Play className="size-5 fill-current" />
                      <span>{savedResume ? 'استكمال الجلسة' : 'ابدأ الجلسة'}</span>
                    </button>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {canOfferQuick ? (
                        <button
                          type="button"
                          onClick={() => void health.startRoutinePlayback(routine, { quickMode: true })}
                          title="مجموعة واحدة لكل تمرين وراحة مختصرة للحفاظ على الاستمرارية"
                          className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-warning-border bg-warning-soft/70 px-3 text-xs font-bold text-warning-text transition-colors hover:bg-warning-soft"
                        >
                          <Zap className="size-3.5" />
                          <span>نسخة سريعة (طاقة قليلة)</span>
                        </button>
                      ) : (
                        <span />
                      )}

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setActionError('');
                            setAction({ occurrence: o, type: 'defer' });
                            setTarget(date);
                            setReason('');
                          }}
                          className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border border-border-default bg-bg-subtle px-3 text-xs font-bold text-text-secondary transition-colors hover:text-text-primary"
                        >
                          <CalendarClock className="size-3.5" />
                          <span>تأجيل</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActionError('');
                            setAction({ occurrence: o, type: 'skip' });
                            setReason('');
                          }}
                          className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border border-border-default bg-bg-subtle px-3 text-xs font-bold text-text-secondary transition-colors hover:text-text-primary"
                        >
                          <SkipForward className="size-3.5" />
                          <span>تخطي</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* 2. Active Nutrition Card */}
      <NutritionCard />

      {/* 3. Quiet 7-Day Adherence Strip */}
      <section className="rounded-2xl border border-border-default bg-bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-black text-text-primary">آخر ٧ أيام</h2>
            <p className="mt-0.5 text-xs text-text-muted">
              {stats.planned > 0 ? (
                <>
                  {stats.completed} من {stats.planned} جلسات مقررة ({Math.round((stats.completed / stats.planned) * 100)}٪)
                  {stats.partial > 0 ? ` · جزئي: ${stats.partial}` : ''}
                  {stats.skipped > 0 ? ` · متخطى: ${stats.skipped}` : ''}
                </>
              ) : (
                'لا توجد جلسات مقررة خلال آخر ٧ أيام'
              )}
            </p>
          </div>
          <Link
            to="/health/progress"
            className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-xl bg-bg-subtle px-3 text-xs font-bold text-text-secondary no-underline transition-colors hover:text-space-text"
          >
            <span>السجل</span>
            <ChevronLeft className="size-3.5" />
          </Link>
        </div>

        <div className="mt-3.5 grid grid-cols-7 gap-1.5 text-center">
          {weekByDay.map((d) => {
            const hasCompleted = d.items.some((i) => i.status === 'completed');
            const allCompleted = d.items.length > 0 && d.items.every((i) => i.status === 'completed');
            const hasPartial = d.items.some((i) => i.status === 'partial');
            const hasSkipped = d.items.some((i) => i.status === 'skipped');
            const isToday = d.dateStr === date;

            let symbol = '•';
            let chipStyle = 'border-border-subtle bg-bg-subtle/60 text-text-muted';
            if (allCompleted) {
              symbol = '✓';
              chipStyle = 'border-success-border bg-success-soft text-success-text font-black';
            } else if (hasCompleted || hasPartial) {
              symbol = '◐';
              chipStyle = 'border-warning-border bg-warning-soft text-warning-text font-bold';
            } else if (hasSkipped) {
              symbol = '—';
              chipStyle = 'border-border-default bg-bg-subtle text-text-muted';
            } else if (d.isRest) {
              symbol = '🌿';
              chipStyle = 'border-border-subtle bg-bg-subtle/50 text-text-secondary';
            }

            return (
              <div
                key={d.dateStr}
                className={`flex flex-col items-center gap-1 rounded-xl border px-1 py-2 text-[10.5px] ${chipStyle} ${
                  isToday ? 'ring-1 ring-space-primary/50' : ''
                }`}
              >
                <span className="truncate font-semibold opacity-80">{d.dayShort}</span>
                <span className="text-xs leading-none">{symbol}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Defer / Skip Sheet */}
      <ResponsiveOverlay
        open={!!action}
        onOpenChange={(open) => {
          if (!open) setAction(undefined);
        }}
        kind="form"
        title={action?.type === 'defer' ? 'تأجيل الجلسة' : 'تخطي الجلسة'}
        description="باقي الجدول يظل في مواعيده. التخطي لا يُحسب إنجازًا."
        desktopClassName="max-w-md"
        footer={
          <button
            type="submit"
            form="health-occurrence-action-form"
            disabled={busy}
            className="bg-[var(--h-primary)] text-[var(--h-on-primary)] transition-all hover:bg-[var(--h-primary-hover)] active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed min-h-11 w-full cursor-pointer rounded-xl px-5 text-sm font-black"
          >
            {busy ? 'جارٍ الحفظ…' : 'حفظ'}
          </button>
        }
      >
        <form
          id="health-occurrence-action-form"
          className="flex flex-col gap-4 [&>*]:shrink-0"
          onSubmit={handleSubmitAction}
        >
          {actionError && (
            <p role="alert" className="rounded-xl border border-danger-border bg-danger-soft px-3 py-2 text-xs font-bold text-danger-text">
              {actionError}
            </p>
          )}

          {action?.type === 'defer' && (
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-text-primary">التاريخ الجديد</label>
              <DatePicker
                value={target}
                onChange={setTarget}
                presetContext="schedule"
                ariaLabel="التاريخ الجديد للجلسة"
                placeholder="اختر التاريخ الجديد"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="occ-reason" className="block text-xs font-bold text-text-primary">
              سبب اختياري
            </label>
            <textarea
              id="occ-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="مثال: يوم عمل طويل أو سفر..."
              className="w-full rounded-xl border border-border-default bg-bg-subtle px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:border-space-primary focus:outline-none"
            />
          </div>
        </form>
      </ResponsiveOverlay>
    </div>
  );
}
