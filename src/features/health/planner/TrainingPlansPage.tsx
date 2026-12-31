import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Archive,
  Calendar,
  ChevronDown,
  Copy,
  Edit3,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import type { TrainingPlan } from '../../../types/health';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../../../components/ui/dropdown-menu';
import { useHealthRecords } from '../hooks/useHealthRecords';
import {
  archiveTraining,
  localToday,
  newId,
  pauseTraining,
  putHealth,
  routineForSession,
} from '../data/trainingRepository';
import { useHealthControllerContext } from '../HealthContext';
import { TrainingPlanEditor } from './TrainingPlanEditor';
import { ScheduleEditorSheet, nextRunDate } from './ScheduleEditorSheet';
import { FOUNDATION_LEVELS_PLAN } from '../../../db/seeds/foundationLevels';
import { ExerciseAnimation } from '../player/components/ExerciseAnimation';

const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

export function TrainingPlansPage() {
  const { rows, loading, error } = useHealthRecords();
  const health = useHealthControllerContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const [editor, setEditor] = useState<TrainingPlan | 'new' | null>(null);
  const [opened, setOpened] = useState<string>();
  const [schedule, setSchedule] = useState<TrainingPlan>();
  const [showArchived, setShowArchived] = useState(false);
  const [archiveConfirm, setArchiveConfirm] = useState<TrainingPlan | null>(null);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setEditor('new');
      setSearchParams(
        (curr) => {
          const next = new URLSearchParams(curr);
          next.delete('new');
          return next;
        },
        { replace: true }
      );
    }
  }, [searchParams, setSearchParams]);

  const plans = rows('plan');
  const runs = rows('run');
  const executions = rows('execution');

  const perform = async (f: () => Promise<unknown>, successMsg?: string) => {
    setActionError('');
    try {
      await f();
      if (successMsg) toast.success(successMsg);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'تعذر حفظ التغيير');
    }
  };

  const duplicatePlan = (plan: TrainingPlan) =>
    perform(async () => {
      const copy: TrainingPlan = {
        ...structuredClone(plan),
        id: newId(),
        name: `${plan.name} — نسخة`,
        template: false,
        archived: false,
        updatedAt: new Date().toISOString(),
      };
      await putHealth('plan', copy);
    }, 'تم نسخ الخطة ✓');

  const visiblePlans = plans.filter((p) => p.archived === showArchived);
  const selected = plans.find((p) => p.id === opened);

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-border-default bg-bg-subtle p-1">
          <button
            type="button"
            onClick={() => setShowArchived(false)}
            className={`min-h-9 cursor-pointer rounded-lg px-3.5 text-xs font-bold transition-colors ${
              !showArchived
                ? 'bg-bg-surface text-text-primary shadow-xs'
                : 'text-text-muted hover:text-text-primary'
            }`}
          >
            النشطة ({plans.filter((p) => !p.archived).length})
          </button>
          <button
            type="button"
            onClick={() => setShowArchived(true)}
            className={`min-h-9 cursor-pointer rounded-lg px-3.5 text-xs font-bold transition-colors ${
              showArchived
                ? 'bg-bg-surface text-text-primary shadow-xs'
                : 'text-text-muted hover:text-text-primary'
            }`}
          >
            المؤرشفة ({plans.filter((p) => p.archived).length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => setEditor('new')}
          className="bg-[var(--h-primary)] text-[var(--h-on-primary)] transition-all hover:bg-[var(--h-primary-hover)] active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-4 text-sm font-black shadow-xs"
        >
          <Plus className="size-4" />
          <span>خطة جديدة</span>
        </button>
      </div>

      {(error || actionError) && (
        <div
          role="alert"
          className="rounded-2xl border border-danger-border bg-danger-soft px-4 py-3 text-xs font-bold text-danger-text"
        >
          {error || actionError}
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status">
          <div className="h-40 animate-pulse rounded-2xl bg-bg-subtle" />
          <div className="h-40 animate-pulse rounded-2xl bg-bg-subtle" />
        </div>
      ) : visiblePlans.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visiblePlans.map((p) => {
            const run = runs.find((r) => r.planId === p.id && !r.endedOn);
            const paused = run?.pauses.some((pause) => !pause.until);
            const nextDate = run && !paused ? nextRunDate(p, run) : undefined;
            const totalExercises = p.sessions.reduce((n, s) => n + s.items.length, 0);

            return (
              <article
                key={p.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-border-default bg-bg-surface p-4 shadow-[var(--shadow-card)] transition-colors hover:border-space-border/60"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-base font-black text-text-primary">{p.name}</h2>
                      <p className="mt-1 text-xs font-medium text-text-muted">
                        {p.sessions.length} جلسة · {totalExercises} تمرين
                      </p>
                    </div>

                    <DropdownMenu dir="rtl">
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          aria-label={`خيارات ${p.name}`}
                          className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-xl border border-border-default bg-bg-subtle text-text-secondary hover:text-text-primary"
                        >
                          <MoreHorizontal className="size-4" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-52 rounded-2xl p-1.5">
                        <DropdownMenuItem onClick={() => setEditor(p)} className="min-h-10 gap-2 rounded-xl cursor-pointer">
                          <Edit3 className="size-4" />
                          <span>تعديل التمارين</span>
                        </DropdownMenuItem>
                        {!p.archived && (
                          <DropdownMenuItem onClick={() => setSchedule(p)} className="min-h-10 gap-2 rounded-xl cursor-pointer">
                            <Calendar className="size-4" />
                            <span>{run ? 'تعديل الجدول / المدة' : 'جدولة الخطة'}</span>
                          </DropdownMenuItem>
                        )}
                        {run && !p.archived && (
                          <DropdownMenuItem
                            onClick={() =>
                              void perform(
                                () => pauseTraining(run),
                                paused ? 'تم استئناف المتابعة' : 'تم إيقاف المتابعة مؤقتًا'
                              )
                            }
                            className="min-h-10 gap-2 rounded-xl cursor-pointer"
                          >
                            {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
                            <span>{paused ? 'استئناف المتابعة' : 'إيقاف مؤقت'}</span>
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onClick={() => void duplicatePlan(p)} className="min-h-10 gap-2 rounded-xl cursor-pointer">
                          <Copy className="size-4" />
                          <span>نسخ الخطة</span>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={() => setArchiveConfirm(p)}
                          className={`min-h-10 gap-2 rounded-xl cursor-pointer ${
                            !p.archived ? 'text-danger-text focus:text-danger-text' : ''
                          }`}
                        >
                          {p.archived ? <RotateCcw className="size-4" /> : <Archive className="size-4" />}
                          <span>{p.archived ? 'إعادة الخطة' : 'أرشفة الخطة'}</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  {(p.needsReview || p.template) && (
                    <div className="flex flex-wrap gap-1.5">
                      {p.needsReview && (
                        <span className="rounded-full border border-warning-border bg-warning-soft px-2.5 py-0.5 text-[10.5px] font-bold text-warning-text">
                          تحتاج مراجعة المحتوى
                        </span>
                      )}
                      {p.template && (
                        <span className="rounded-full border border-border-default bg-bg-subtle px-2.5 py-0.5 text-[10.5px] font-bold text-text-muted">
                          قالب اختياري
                        </span>
                      )}
                    </div>
                  )}

                  <div className="rounded-xl bg-bg-subtle px-3 py-2 text-xs text-text-secondary">
                    {run ? (
                      paused ? (
                        <span className="font-bold text-warning-text">المتابعة متوقفة مؤقتًا</span>
                      ) : (
                        <span>
                          {run.rules.length} موعد أسبوعي · التالي:{' '}
                          <strong className="text-text-primary">{nextDate ?? 'لا توجد جلسة قادمة'}</strong>
                          {run.endDate ? ` · حتى ${run.endDate}` : ''}
                        </span>
                      )
                    ) : (
                      <span className="text-text-muted">بدون جدول · جاهزة للتشغيل في أي وقت</span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {p.sessions.length === 1 && !p.archived && (
                    <button
                      type="button"
                      onClick={() =>
                        void health.startRoutinePlayback(routineForSession(p, p.sessions[0]))
                      }
                      className="bg-[var(--h-primary)] text-[var(--h-on-primary)] transition-all hover:bg-[var(--h-primary-hover)] active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed inline-flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-black"
                    >
                      <Play className="size-3.5 fill-current" />
                      <span>ابدأ</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setOpened(p.id)}
                    className={`min-h-10 cursor-pointer rounded-xl border border-border-default bg-bg-subtle px-4 text-xs font-bold text-text-primary transition-colors hover:border-space-border ${
                      p.sessions.length === 1 && !p.archived ? '' : 'flex-1'
                    }`}
                  >
                    فتح الخطة
                  </button>
                  {!p.archived && !run && (
                    <button
                      type="button"
                      onClick={() => setSchedule(p)}
                      className="min-h-10 cursor-pointer rounded-xl px-3 text-xs font-bold text-space-text hover:bg-space-soft"
                    >
                      جدولة
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-border-default bg-bg-surface p-8 text-center">
          <p className="text-sm text-text-muted">
            {showArchived ? 'لا توجد خطط مؤرشفة.' : 'أضف أول خطة بتمارينك المفضلة للبدء.'}
          </p>
        </div>
      )}

      {/* Optional Reference Levels */}
      <details className="group rounded-2xl border border-border-default bg-bg-surface p-4">
        <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-bold text-text-secondary">
          <span>المستويات المحفوظة سابقًا (مرجع اختياري)</span>
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-4 space-y-2.5">
          {FOUNDATION_LEVELS_PLAN.map((l) => (
            <details key={l.levelNumber} className="rounded-xl border border-border-subtle bg-bg-subtle/50 p-3">
              <summary className="cursor-pointer text-xs font-bold text-text-primary">{l.title}</summary>
              <p className="mt-1 text-xs text-text-muted">{l.goal}</p>
              <div className="mt-2 space-y-2">
                {l.sections.map((s, i) => (
                  <div key={i} className="rounded-lg bg-bg-surface p-2.5 text-xs">
                    <h3 className="font-bold text-text-primary">{s.title}</h3>
                    {s.exercises.map((e, j) => (
                      <p key={j} className="text-text-secondary">
                        {e.arabicName} · {e.sets} مجموعة ·{' '}
                        {e.reps ? `${e.reps} تكرار` : `${e.durationSeconds ?? e.holdSeconds ?? 0} ثانية`}
                      </p>
                    ))}
                  </div>
                ))}
              </div>
            </details>
          ))}
        </div>
      </details>

      <div className="flex justify-end">
        <Link to="/health/progress" className="text-xs font-bold text-space-text hover:underline">
          السجل والمتابعة التاريخية ←
        </Link>
      </div>

      {/* Plan Details Overlay */}
      <ResponsiveOverlay
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) setOpened(undefined);
        }}
        kind="details"
        title={selected?.name ?? ''}
        description={selected?.description || undefined}
        desktopClassName="max-w-2xl"
      >
        {selected && (
          <div className="space-y-5 pb-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setOpened(undefined);
                  setEditor(selected);
                }}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-border-default bg-bg-subtle px-3.5 text-xs font-bold text-text-primary hover:border-space-border"
              >
                <Edit3 className="size-3.5" />
                <span>تعديل</span>
              </button>
              {!selected.archived && (
                <button
                  type="button"
                  onClick={() => {
                    setOpened(undefined);
                    setSchedule(selected);
                  }}
                  className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-border-default bg-bg-subtle px-3.5 text-xs font-bold text-text-primary hover:border-space-border"
                >
                  <Calendar className="size-3.5" />
                  <span>ضبط الجدول</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void duplicatePlan(selected)}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-border-default bg-bg-subtle px-3.5 text-xs font-bold text-text-primary hover:border-space-border"
              >
                <Copy className="size-3.5" />
                <span>نسخ</span>
              </button>
              <button
                type="button"
                onClick={() => setArchiveConfirm(selected)}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-border-default bg-bg-subtle px-3.5 text-xs font-bold text-text-primary hover:border-danger-border hover:text-danger-text"
              >
                {selected.archived ? <RotateCcw className="size-3.5" /> : <Archive className="size-3.5" />}
                <span>{selected.archived ? 'إعادة الخطة' : 'أرشفة'}</span>
              </button>
            </div>

            <div className="space-y-3">
              {selected.sessions.map((s) => {
                const routine = routineForSession(selected, s);
                const hasMultiSets = s.items.some((i) => i.sets > 1);
                return (
                  <div
                    key={s.id}
                    className="space-y-3 rounded-2xl border border-border-default bg-bg-subtle/50 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-black text-text-primary">{s.name}</h3>
                        <p className="text-xs text-text-muted">
                          {s.items.length} تمرين · نحو {routine.totalEstimatedMinutes} دقيقة
                          {s.week ? ` · أسبوع ${s.week}` : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {hasMultiSets && !selected.archived && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpened(undefined);
                              void health.startRoutinePlayback(routine, { quickMode: true });
                            }}
                            className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl border border-warning-border bg-warning-soft/70 px-3 text-xs font-bold text-warning-text"
                          >
                            <Zap className="size-3.5" />
                            <span>نسخة سريعة</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={selected.archived}
                          onClick={() => {
                            setOpened(undefined);
                            void health.startRoutinePlayback(routine);
                          }}
                          className="bg-[var(--h-primary)] text-[var(--h-on-primary)] transition-all hover:bg-[var(--h-primary-hover)] active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-black"
                        >
                          <Play className="size-3.5 fill-current" />
                          <span>ابدأ الجلسة</span>
                        </button>
                      </div>
                    </div>

                    {s.items.length > 0 && (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {s.items.map((item, idx) => {
                          const ex = health.exercises.find((e) => e.id === item.exerciseId);
                          return (
                            <div
                              key={item.id}
                              className="flex items-center gap-2.5 rounded-xl bg-bg-surface px-2.5 py-2 text-xs"
                            >
                              <div className="size-9 shrink-0 overflow-hidden rounded-lg bg-bg-subtle">
                                <ExerciseAnimation
                                  exercise={ex}
                                  thumbnail
                                  className="h-full w-full border-0 rounded-none"
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <span className="block truncate font-bold text-text-primary">
                                  {idx + 1}. {ex?.arabicName ?? 'تمرين'}
                                </span>
                                <span className="block text-[11px] text-text-muted">
                                  {item.sets}×{' '}
                                  {item.reps
                                    ? `${item.reps} تكرار`
                                    : `${item.durationSeconds ?? item.holdSeconds ?? 45}ث`}
                                  {item.sides === 'each' ? ' (لكل جانب)' : ''}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {runs
              .filter((r) => r.planId === selected.id && !r.endedOn)
              .map((run) => {
                const paused = run.pauses.some((p) => !p.until);
                return (
                  <div
                    key={run.id}
                    className="space-y-3 rounded-2xl border border-border-default bg-bg-subtle/50 p-4 text-xs"
                  >
                    {run.migrationReview && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-border bg-warning-soft p-3 text-warning-text">
                        <span>{run.migrationReview}</span>
                        <button
                          type="button"
                          onClick={() =>
                            void perform(
                              () => putHealth('run', { ...run, endedOn: localToday() }),
                              'تم إيقاف الموعد'
                            )
                          }
                          className="min-h-8 cursor-pointer rounded-lg border border-warning-border bg-bg-surface px-2.5 text-[11px] font-bold text-warning-text"
                        >
                          إيقاف هذا الموعد
                        </button>
                      </div>
                    )}
                    <p className="font-bold text-text-primary">
                      {run.rules.map((r) => `${DAYS[r.day]} ${r.time ?? 'بدون وقت'}`).join(' · ')}
                    </p>
                    <p className="text-text-muted">
                      البداية: {run.startDate ?? 'غير معروفة'} · النهاية: {run.endDate ?? 'مستمرة'}
                    </p>
                    <p className="text-text-secondary">
                      {paused
                        ? 'متوقفة؛ الاستئناف يبدأ من اليوم دون تعويض الفترة السابقة'
                        : `الجلسة القادمة: ${nextRunDate(selected, run) ?? 'لا توجد جلسة قادمة'}`}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void perform(
                            () => pauseTraining(run),
                            paused ? 'تم الاستئناف' : 'تم الإيقاف مؤقتًا'
                          )
                        }
                        className="min-h-9 cursor-pointer rounded-xl border border-border-default bg-bg-surface px-3 font-bold text-text-primary"
                      >
                        {paused ? 'استئناف' : 'إيقاف مؤقت'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOpened(undefined);
                          setSchedule(selected);
                        }}
                        className="min-h-9 cursor-pointer rounded-xl border border-border-default bg-bg-surface px-3 font-bold text-text-primary"
                      >
                        تعديل الجدول
                      </button>
                    </div>
                  </div>
                );
              })}

            {executions.some((l) => l.trainingPlanId === selected.id) && (
              <details className="rounded-2xl border border-border-default bg-bg-subtle/40 p-3">
                <summary className="cursor-pointer text-xs font-bold text-text-primary">
                  سجل تنفيذ هذه الخطة
                </summary>
                <div className="mt-2 divide-y divide-border-subtle text-xs">
                  {executions
                    .filter((l) => l.trainingPlanId === selected.id)
                    .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
                    .map((l) => (
                      <p className="py-2 text-text-secondary" key={l.id}>
                        {new Date(l.completedAt).toLocaleString('ar-EG')} · {l.routineName} ·{' '}
                        {l.exercisesCompleted}/{l.totalExercises}
                        {l.occurrenceId ? ' · موعد مسجل' : ' · تنفيذ إضافي'}
                      </p>
                    ))}
                </div>
              </details>
            )}
          </div>
        )}
      </ResponsiveOverlay>

      {editor && (
        <TrainingPlanEditor
          initial={editor === 'new' ? undefined : editor}
          close={() => setEditor(null)}
        />
      )}

      {schedule && (
        <ScheduleEditorSheet
          plan={schedule}
          run={runs.find((r) => r.planId === schedule.id && !r.endedOn)}
          close={() => setSchedule(undefined)}
        />
      )}

      <ConfirmOverlay
        open={!!archiveConfirm}
        onCancel={() => setArchiveConfirm(null)}
        tone={archiveConfirm?.archived ? 'primary' : 'warning'}
        title={archiveConfirm?.archived ? 'إعادة الخطة للنشطة؟' : 'أرشفة الخطة؟'}
        description={
          archiveConfirm?.archived
            ? 'ستعود الخطة إلى قائمة خططك النشطة دون استعادة جدولها السابق تلقائيًا.'
            : 'ستتوقف مواعيدها الجديدة مع الاحتفاظ الكامل بسجل التنفيذ السابق.'
        }
        confirmLabel={archiveConfirm?.archived ? 'إعادة الخطة' : 'أرشفة'}
        cancelLabel="إلغاء"
        onConfirm={() => {
          if (!archiveConfirm) return;
          const targetPlan = archiveConfirm;
          setArchiveConfirm(null);
          setOpened(undefined);
          void perform(
            () => archiveTraining(targetPlan),
            targetPlan.archived ? 'تمت إعادة الخطة ✓' : 'تمت أرشفة الخطة'
          );
        }}
      />
    </div>
  );
}
