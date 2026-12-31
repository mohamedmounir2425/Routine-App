import React from 'react';
import {
  Flame,
  Clock,
  CheckCircle2,
  HeartHandshake,
  TrendingDown,
  Calendar as CalendarIcon,
  Smile,
  Meh,
} from 'lucide-react';
import { WorkoutLog } from '../../../types';
import { getLocalDateString } from '../../../utils/dateUtils';
import { StreakStats } from '../../../db';

interface Props {
  streakStats: StreakStats;
  workoutLogs: WorkoutLog[];
}

export const ProgressStats: React.FC<Props> = ({ streakStats, workoutLogs }) => {
  const logsWithPain = workoutLogs.filter((l) => l.postPainScore !== undefined);
  const avgPostPain =
    logsWithPain.length > 0
      ? (
          logsWithPain.reduce((acc, l) => acc + (l.postPainScore || 0), 0) / logsWithPain.length
        ).toFixed(1)
      : null;

  const avgPrePain =
    logsWithPain.length > 0
      ? (
          logsWithPain.reduce((acc, l) => acc + (l.prePainScore || 0), 0) / logsWithPain.length
        ).toFixed(1)
      : null;

  const last14Days = Array.from({ length: 14 }).map((_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (13 - i));
    const dStr = getLocalDateString(d);
    const hasLog = workoutLogs.some((l) => getLocalDateString(new Date(l.completedAt)) === dStr);
    const dayLetter = ['أحد', 'اثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'][d.getDay()];
    return { date: d, dStr, hasLog, dayLetter, dayNum: d.getDate() };
  });

  const activeDaysIn14 = last14Days.filter((d) => d.hasLog).length;

  return (
    <div className="space-y-5">
      {/* Hero Stats Grid */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-border-default bg-bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-text-muted">الالتزام الحالي</span>
            <Flame className="h-5 w-5 fill-warning-base text-warning-base" />
          </div>
          <div className="font-mono text-3xl font-black text-warning-text">
            {streakStats.currentStreak}
          </div>
          <div className="mt-1 text-xs text-text-muted">
            أطول فترة: {streakStats.longestStreak} يومًا
          </div>
        </div>

        <div className="rounded-2xl border border-border-default bg-bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-text-muted">إجمالي الجلسات</span>
            <CheckCircle2 className="h-5 w-5 text-success-base" />
          </div>
          <div className="font-mono text-3xl font-black text-success-text">
            {streakStats.totalWorkouts}
          </div>
          <div className="mt-1 text-xs text-text-muted">جلسة مسجلة</div>
        </div>

        <div className="rounded-2xl border border-border-default bg-bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-text-muted">وقت الاستثمار</span>
            <Clock className="h-5 w-5 text-info-base" />
          </div>
          <div className="font-mono text-3xl font-black text-info-text">
            {streakStats.totalMinutes}
          </div>
          <div className="mt-1 text-xs text-text-muted">دقيقة حركة</div>
        </div>

        {avgPostPain !== null ? (
          <div className="rounded-2xl border border-border-default bg-bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-text-muted">متوسط الألم بعد التمرين</span>
              <TrendingDown className="h-5 w-5 text-space-text" />
            </div>
            <div className="font-mono text-3xl font-black text-space-text">
              {avgPostPain} <span className="text-sm font-normal text-text-muted">/ 10</span>
            </div>
            <div className="mt-1 text-xs font-semibold text-text-muted">
              من {logsWithPain.length} جلسة مقيّمة
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-border-default bg-bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-text-muted">أيام نشطة (آخر 14)</span>
              <CalendarIcon className="h-5 w-5 text-space-text" />
            </div>
            <div className="font-mono text-3xl font-black text-space-text">
              {activeDaysIn14} <span className="text-sm font-normal text-text-muted">/ 14</span>
            </div>
            <div className="mt-1 text-xs text-text-muted">يومًا فيها تمرين مسجل</div>
          </div>
        )}
      </div>

      {/* Middle Section */}
      <div className={`grid grid-cols-1 gap-4 ${avgPostPain !== null ? 'lg:grid-cols-2' : ''}`}>
        <div className="flex min-w-0 flex-col justify-between rounded-2xl border border-border-default bg-bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
          <div>
            <h3 className="mb-4 flex items-center gap-2 text-sm font-black text-text-primary">
              <CalendarIcon className="h-4 w-4 text-space-text" />
              التزام آخر أسبوعين
            </h3>

            <div className="grid grid-cols-7 gap-1.5 text-center sm:gap-2">
              {last14Days.map((d, i) => (
                <div
                  key={i}
                  className={`flex min-w-0 flex-col items-center justify-between gap-1 rounded-xl border p-1.5 transition-all sm:p-2.5 ${
                    d.hasLog
                      ? 'border-success-border bg-success-soft font-bold text-success-text'
                      : 'border-border-subtle bg-bg-subtle text-text-muted'
                  }`}
                >
                  <span className="truncate text-[10px]">{d.dayLetter}</span>
                  <span className="text-xs font-bold sm:text-sm">{d.dayNum}</span>
                  <span className="mt-0.5 text-xs">{d.hasLog ? '✓' : '•'}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-4 text-center text-[11px] text-text-muted">
            {streakStats.currentStreak > 0
              ? `أنت ملتزم لـ ${streakStats.currentStreak} أيام متتالية! استمر`
              : 'ابدأ اليوم لتبني سلسلتك'}
          </div>
        </div>

        {avgPostPain !== null && (
          <div className="flex min-w-0 flex-col justify-between rounded-2xl border border-border-default bg-bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
            <div>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-black text-text-primary">
                  <HeartHandshake className="h-4 w-4 text-space-text" />
                  تقييم الألم المسجّل قبل وبعد
                </h3>
                <span className="text-xs text-text-muted">0 = راحة | 10 = ألم</span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex items-center justify-between rounded-2xl border border-border-subtle bg-bg-subtle p-4">
                  <div>
                    <div className="text-xs text-text-muted">المتوسط قبل:</div>
                    <div className="mt-1 text-2xl font-bold text-warning-text">{avgPrePain} / 10</div>
                  </div>
                  <Meh className="h-8 w-8 text-warning-base" />
                </div>

                <div className="flex items-center justify-between rounded-2xl border border-border-subtle bg-bg-subtle p-4">
                  <div>
                    <div className="text-xs text-text-muted">المتوسط بعد:</div>
                    <div className="mt-1 text-2xl font-bold text-success-text">{avgPostPain} / 10</div>
                  </div>
                  <Smile className="h-8 w-8 text-success-base" />
                </div>
              </div>
            </div>
            <p className="mt-4 rounded-xl border border-border-subtle bg-bg-subtle p-3 text-xs leading-relaxed text-text-secondary">
              الأرقام مبنية على تقييماتك اليدوية داخل الجلسات التي فعّلت فيها تتبع الألم.
            </p>
          </div>
        )}
      </div>

      {/* Recent Workout Logs */}
      <div className="rounded-2xl border border-border-default bg-bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
        <h3 className="mb-4 text-sm font-black text-text-primary">
          سجل الجلسات السابقة ({workoutLogs.length})
        </h3>

        {workoutLogs.length === 0 ? (
          <div className="py-8 text-center text-xs text-text-muted">
            لم تسجل أي تمارين بعد. ابدأ أول جلسة اليوم ليظهر إنجازك هنا!
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {workoutLogs.map((log) => {
              const dateStr = new Date(log.completedAt).toLocaleDateString('ar-EG', {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <div
                  key={log.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-border-subtle bg-bg-subtle p-3.5 text-xs sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-text-primary">{log.routineName}</div>
                    <div className="mt-0.5 text-[11px] text-text-muted">
                      {dateStr} · {log.exercisesCompleted}/{log.totalExercises} تمارين ·{' '}
                      {log.trainingPlanId
                        ? log.occurrenceId
                          ? 'موعد مسجل'
                          : 'تنفيذ إضافي'
                        : 'سجل قديم أو تمرين منفرد'}
                    </div>
                    {log.executionSnapshot && (
                      <details className="mt-2 text-text-secondary">
                        <summary className="cursor-pointer font-semibold">
                          تفاصيل التنفيذ المحفوظة
                        </summary>
                        <div className="mt-1 space-y-0.5 text-[11px]">
                          {log.executionSnapshot.map((e, i) => (
                            <p key={i}>
                              {e.arabicName || e.name} ·{' '}
                              {e.reps ? `${e.reps} تكرار` : `${e.durationSeconds} ثانية`} · راحة{' '}
                              {e.restAfterSeconds}ث
                            </p>
                          ))}
                        </div>
                      </details>
                    )}
                    {log.notes && (
                      <div className="mt-1.5 rounded-lg border border-border-subtle bg-bg-surface px-2.5 py-1.5 text-[11px] text-text-secondary">
                        «{log.notes}»
                      </div>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2 self-end sm:self-auto">
                    <span className="rounded-lg border border-border-default bg-bg-surface px-2.5 py-1 font-semibold text-text-secondary">
                      ⏱ {log.durationMinutes} د
                    </span>
                    {log.postPainScore !== undefined && (
                      <span className="rounded-lg border border-space-border bg-space-soft px-2.5 py-1 font-semibold text-space-text">
                        الألم: {log.postPainScore}/10
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
