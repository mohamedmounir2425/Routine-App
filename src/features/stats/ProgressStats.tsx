import React from 'react';
import { useDexieLiveQuery as useLiveQuery } from '../../hooks/useDexieLiveQuery';
import {
  Flame,
  Clock,
  CheckCircle2,
  HeartHandshake,
  TrendingDown,
  Calendar as CalendarIcon,
  Smile,
  Meh,
  Target,
  PlusCircle,
} from 'lucide-react';
import { WorkoutLog } from '../../types';
import { StreakStats } from '../../db';
import { getHealthAdherenceMetrics } from '../../db/healthPlanService';
import { SpaceShell } from '../../components/layout/SpaceShell';
import { getLocalDateString } from '../../utils/dateUtils';

interface Props {
  streakStats: StreakStats;
  workoutLogs: WorkoutLog[];
}

export const ProgressStats: React.FC<Props> = ({ streakStats, workoutLogs }) => {
  const adherence = useLiveQuery(() => getHealthAdherenceMetrics(14), [workoutLogs.length], null);

  // Compute Pain trends only from logs that actually recorded pain
  const logsWithPain = workoutLogs.filter(
    l => l.postPainScore !== undefined || l.prePainScore !== undefined
  );
  const avgPostPain =
    logsWithPain.length > 0
      ? (
          logsWithPain.reduce((acc, l) => acc + (l.postPainScore ?? 0), 0) / logsWithPain.length
        ).toFixed(1)
      : null;

  const avgPrePain =
    logsWithPain.length > 0
      ? (
          logsWithPain.reduce((acc, l) => acc + (l.prePainScore ?? 0), 0) / logsWithPain.length
        ).toFixed(1)
      : null;

  // Last 14 days calendar representation using local timezone
  const last14Days = Array.from({ length: 14 }).map((_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (13 - i));
    const dStr = getLocalDateString(d);
    const hasLog = workoutLogs.some(l => {
      if (l.localDate) return l.localDate === dStr;
      const parsed = new Date(l.completedAt);
      return !Number.isNaN(parsed.getTime()) && getLocalDateString(parsed) === dStr;
    });
    const dayLetter = ['أحد', 'اثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'][d.getDay()];
    return {
      date: d,
      dStr,
      hasLog,
      dayLetter,
      dayNum: d.getDate(),
    };
  });

  return (
    <SpaceShell
      icon="📊"
      title="السجل والمتابعة"
      subtitle="متابعة دقيقة لالتزامك بالجلسات المجدولة، التمارين الإضافية، وسجل التنفيذ التاريخي"
      badge={
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl liquid-glass-pill text-xs font-bold text-amber-400">
          <Flame className="w-4 h-4 fill-amber-400" />
          <span>{streakStats.currentStreak} أيام التزام</span>
        </div>
      }
    >
      <div className="space-y-6 pb-20">
        {/* Hero Stats Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Streak */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 relative overflow-hidden">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-slate-400 font-medium">الالتزام الحالي</span>
              <Flame className="w-5 h-5 text-amber-400 fill-amber-400" />
            </div>
            <div className="text-3xl font-black text-amber-400 font-mono">
              {streakStats.currentStreak}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              أطول فترة: {streakStats.longestStreak} يوماً
            </div>
          </div>

          {/* Scheduled Adherence */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 relative overflow-hidden">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-slate-400 font-medium">الالتزام بالمجدول (14 يوم)</span>
              <Target className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="text-3xl font-black text-emerald-400 font-mono">
              {adherence ? `${adherence.adherenceRate}%` : '—'}
            </div>
            <div className="text-xs text-slate-400 mt-1">
              {adherence
                ? `${adherence.completedScheduledCount + adherence.partialScheduledCount} من ${adherence.scheduledCount} جلسات مجدولة`
                : 'جاري الحساب...'}
            </div>
          </div>

          {/* Total Sessions & Ad-Hoc */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 relative overflow-hidden">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-slate-400 font-medium">إجمالي الجلسات المنفذة</span>
              <CheckCircle2 className="w-5 h-5 text-teal-400" />
            </div>
            <div className="text-3xl font-black text-white font-mono">
              {streakStats.totalWorkouts}
            </div>
            <div className="text-xs text-slate-400 mt-1 flex items-center gap-1">
              <PlusCircle className="w-3.5 h-3.5 text-indigo-400" />
              <span>منها {adherence?.adHocCompletedCount ?? 0} إضافية خارج الجدول</span>
            </div>
          </div>

          {/* Total Minutes */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 relative overflow-hidden">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-slate-400 font-medium">إجمالي وقت التمرين</span>
              <Clock className="w-5 h-5 text-sky-400" />
            </div>
            <div className="text-3xl font-black text-sky-400 font-mono">
              {streakStats.totalMinutes}
            </div>
            <div className="text-xs text-slate-500 mt-1">دقيقة من النشاط الرياضي</div>
          </div>
        </div>

        {/* Detailed Adherence Breakdown Bar */}
        {adherence && (
          <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-bold text-slate-200">تفصيل آخر 14 يوماً:</span>
            <div className="flex flex-wrap items-center gap-3 text-slate-300">
              <span className="px-2.5 py-1 rounded-xl bg-emerald-500/15 text-emerald-300 font-bold">
                مكتملة: {adherence.completedScheduledCount}
              </span>
              <span className="px-2.5 py-1 rounded-xl bg-teal-500/15 text-teal-300 font-bold">
                جزئية: {adherence.partialScheduledCount}
              </span>
              <span className="px-2.5 py-1 rounded-xl bg-indigo-500/15 text-indigo-300 font-bold">
                إضافية (خارج الجدول): {adherence.adHocCompletedCount}
              </span>
              <span className="px-2.5 py-1 rounded-xl bg-amber-500/15 text-amber-300 font-bold">
                متخطاة: {adherence.skippedCount}
              </span>
              <span className="px-2.5 py-1 rounded-xl bg-slate-800 text-slate-300 font-bold">
                مؤجلة: {adherence.postponedCount}
              </span>
              <span className="px-2.5 py-1 rounded-xl bg-slate-800 text-slate-400">
                أيام راحة مخططة: {adherence.plannedRestDaysCount}
              </span>
            </div>
          </div>
        )}

        {/* Middle Section: 14-Day Calendar & Optional Pain Analysis */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {/* 14-Day Consistency Calendar */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-bold text-white font-['Tajawal'] flex items-center gap-2 mb-4">
                <CalendarIcon className="w-4 h-4 text-emerald-400" />
                التزام آخر أسبوعين
              </h3>

              <div className="grid grid-cols-7 gap-2 text-center">
                {last14Days.map((d, i) => (
                  <div
                    key={i}
                    className={`p-2.5 rounded-2xl border flex flex-col items-center justify-between gap-1 transition-all ${
                      d.hasLog
                        ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300 font-bold'
                        : 'bg-slate-950/60 border-slate-800/80 text-slate-500'
                    }`}
                  >
                    <span className="text-[10px]">{d.dayLetter}</span>
                    <span className="text-sm font-bold">{d.dayNum}</span>
                    <span className="text-xs mt-0.5">{d.hasLog ? '✓' : '•'}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="text-[11px] text-slate-500 mt-4 text-center">
              {streakStats.currentStreak > 0
                ? `أنت ملتزم لـ ${streakStats.currentStreak} أيام متتالية! استمر 💪`
                : 'ابدأ اليوم لتبني سلسلتك'}
            </div>
          </div>

          {/* Optional Pain & Comfort Analysis (only emphasized when pain logs exist) */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-white font-['Tajawal'] flex items-center gap-2">
                  <HeartHandshake className="w-4 h-4 text-teal-400" />
                  مؤشرات الراحة والألم (اختياري)
                </h3>
                <span className="text-xs text-slate-400">0 = راحة | 10 = ألم</span>
              </div>

              {logsWithPain.length === 0 ? (
                <div className="p-6 rounded-2xl bg-slate-950/60 border border-slate-800/80 text-center text-xs text-slate-400">
                  لم تسجل تقييمات ألم في جلساتك (تتبع الألم اختياري تماماً للجلسات العلاجية).
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="bg-slate-950/60 border border-slate-800/80 rounded-2xl p-4 flex items-center justify-between">
                    <div>
                      <div className="text-xs text-slate-400">متوسط الألم قبل:</div>
                      <div className="text-2xl font-bold text-amber-400 mt-1">{avgPrePain} من 10</div>
                    </div>
                    <Meh className="w-8 h-8 text-amber-400/80" />
                  </div>

                  <div className="bg-slate-950/60 border border-slate-800/80 rounded-2xl p-4 flex items-center justify-between">
                    <div>
                      <div className="text-xs text-slate-400">متوسط الألم بعد:</div>
                      <div className="text-2xl font-bold text-emerald-400 mt-1">{avgPostPain} من 10</div>
                    </div>
                    <Smile className="w-8 h-8 text-emerald-400" />
                  </div>
                </div>
              )}
            </div>

            <p className="text-xs text-slate-400 mt-4 leading-relaxed bg-slate-950/40 p-3 rounded-xl border border-slate-800/60 flex items-center gap-2">
              <TrendingDown className="w-4 h-4 text-teal-400 shrink-0" />
              <span>يمكنك تفعيل أو إخفاء تقييم الألم لكل خطة أو جلسة حسب رغبتك.</span>
            </p>
          </div>
        </div>

        {/* Recent Workout Logs (Rendered from immutable snapshot so edits/deletions don't corrupt history) */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6">
          <h3 className="text-sm font-bold text-white font-['Tajawal'] mb-4">
            سجل الجلسات المنفذة ({workoutLogs.length}):
          </h3>

          {workoutLogs.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-500">
              لم تسجل أي تمارين بعد. ابدأ أول جلسة اليوم ليظهر إنجازك هنا!
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {workoutLogs.slice(0, 20).map(log => {
                const dateStr = new Date(log.completedAt).toLocaleDateString('ar-EG', {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                });

                const displayTitle = log.snapshot?.routineName || log.routineName || 'جلسة تمرين';
                const displaySession = log.snapshot?.sessionName || log.sessionName;
                const status = log.status || 'completed';
                const completedCount = log.snapshot?.completedExercisesCount ?? log.exercisesCompleted;
                const totalCount = log.snapshot?.totalExercisesCount ?? log.exercisesCompleted;

                return (
                  <div
                    key={log.id}
                    className="bg-slate-950/70 border border-slate-800/80 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-white text-sm font-['Tajawal']">
                          {displayTitle}
                          {displaySession && displaySession !== displayTitle ? ` — ${displaySession}` : ''}
                        </span>
                        {status === 'partial' ? (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 text-[10px] font-bold">
                            تنفيذ جزئي ({completedCount}/{totalCount})
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px] font-bold">
                            مكتملة
                          </span>
                        )}
                        {log.isAdHoc && (
                          <span className="px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 text-[10px] font-bold">
                            تمرين إضافي
                          </span>
                        )}
                        {!log.enrollmentId && (
                          <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 text-[10px]">
                            سجل سابق
                          </span>
                        )}
                      </div>

                      <div className="text-slate-400 text-[11px]">{dateStr}</div>

                      {log.snapshot?.exercises && log.snapshot.exercises.length > 0 && (
                        <div className="text-[10px] text-slate-400">
                          التمارين: {log.snapshot.exercises.map(e => e.exerciseName).join('، ')}
                        </div>
                      )}

                      {log.notes && (
                        <div className="text-slate-300 text-[11px] mt-1 bg-slate-900/60 px-2 py-1 rounded-lg">
                          "{log.notes}"
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                      <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 font-semibold">
                        ⏱ {log.durationMinutes} د
                      </span>
                      {log.postPainScore !== undefined && (
                        <span className="px-2.5 py-1 rounded-lg bg-teal-500/10 text-teal-400 border border-teal-500/20 font-semibold">
                          ألم بعد: {log.postPainScore}/10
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
    </SpaceShell>
  );
};
