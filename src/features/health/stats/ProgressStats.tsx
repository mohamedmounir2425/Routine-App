import React from 'react';
import { Flame, Clock, CheckCircle2, HeartHandshake, TrendingDown, Calendar as CalendarIcon, Smile, Meh } from 'lucide-react';
import { WorkoutLog } from '../../../types';
import { getLocalDateString } from '../../../utils/dateUtils';
import { StreakStats } from '../../../db';
import { SpaceShell } from '../../../components/layout/SpaceShell';

interface Props {
  streakStats: StreakStats;
  workoutLogs: WorkoutLog[];
}

export const ProgressStats: React.FC<Props> = ({ streakStats, workoutLogs }) => {
  // Compute Pain trends
  const logsWithPain = workoutLogs.filter(l => l.postPainScore !== undefined);
  const avgPostPain = logsWithPain.length > 0
    ? (logsWithPain.reduce((acc, l) => acc + (l.postPainScore || 0), 0) / logsWithPain.length).toFixed(1)
    : '0';

  const avgPrePain = logsWithPain.length > 0
    ? (logsWithPain.reduce((acc, l) => acc + (l.prePainScore || 0), 0) / logsWithPain.length).toFixed(1)
    : '0';

  // Last 14 days calendar representation
  const last14Days = Array.from({ length: 14 }).map((_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (13 - i));
    const dStr = getLocalDateString(d);
    const hasLog = workoutLogs.some(l => getLocalDateString(new Date(l.completedAt)) === dStr);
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
      subtitle="تاريخ جلساتك ومدتها وملاحظاتك. متابعة الخطة تعتمد على المواعيد المسجلة."
      badge={
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-warning-border bg-warning-soft text-xs font-bold text-warning-text">
          <Flame className="w-4 h-4 fill-warning-base text-warning-base" />
          <span>{streakStats.currentStreak} أيام التزام</span>
        </div>
      }
    >
      <div className="space-y-6 pb-20">

      {/* Hero Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Streak */}
        <div className="bg-bg-surface border border-border-default shadow-[var(--shadow-card)] rounded-2xl p-4 sm:p-5 relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-text-muted font-medium">الالتزام الحالي</span>
            <Flame className="w-5 h-5 text-warning-base fill-warning-base" />
          </div>
          <div className="text-3xl font-black text-warning-text font-mono">
            {streakStats.currentStreak}
          </div>
          <div className="text-xs text-text-muted mt-1">أطول فترة: {streakStats.longestStreak} يوماً</div>
        </div>

        {/* Total Sessions */}
        <div className="bg-bg-surface border border-border-default shadow-[var(--shadow-card)] rounded-2xl p-4 sm:p-5 relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-text-muted font-medium">إجمالي الجلسات</span>
            <CheckCircle2 className="w-5 h-5 text-success-base" />
          </div>
          <div className="text-3xl font-black text-success-text font-mono">
            {streakStats.totalWorkouts}
          </div>
          <div className="text-xs text-text-muted mt-1">جلسة مسجلة؛ كاملة أو جزئية</div>
        </div>

        {/* Total Minutes */}
        <div className="bg-bg-surface border border-border-default shadow-[var(--shadow-card)] rounded-2xl p-4 sm:p-5 relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-text-muted font-medium">وقت الاستثمار</span>
            <Clock className="w-5 h-5 text-info-base" />
          </div>
          <div className="text-3xl font-black text-info-text font-mono">
            {streakStats.totalMinutes}
          </div>
          <div className="text-xs text-text-muted mt-1">دقيقة من الحركة الصحية</div>
        </div>

        {/* Pain Trend */}
        <div className="bg-bg-surface border border-border-default shadow-[var(--shadow-card)] rounded-2xl p-4 sm:p-5 relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-text-muted font-medium">معدل الألم بعد التمرين</span>
            <TrendingDown className="w-5 h-5 text-space-text" />
          </div>
          <div className="text-3xl font-black text-space-text font-mono">
            {avgPostPain} <span className="text-sm font-normal text-text-muted">/ 10</span>
          </div>
          <div className="text-xs text-success-text mt-1 font-semibold">تحسن ملحوظ في الراحة</div>
        </div>
      </div>

      {/* Middle Section: Calendar & Pain Analysis in 2-Column Grid on Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* 14-Day Consistency Calendar */}
        <div className="bg-bg-surface border border-border-default shadow-[var(--shadow-card)] rounded-2xl p-4 sm:p-6 flex flex-col justify-between min-w-0">
          <div>
            <h3 className="text-sm font-bold text-text-primary font-['Tajawal'] flex items-center gap-2 mb-4">
              <CalendarIcon className="w-4 h-4 text-space-text" />
              التزام آخر أسبوعين (Consistency Track)
            </h3>

            <div className="grid grid-cols-7 gap-1.5 sm:gap-2 text-center">
              {last14Days.map((d, i) => (
                <div
                  key={i}
                  className={`min-w-0 p-1.5 sm:p-2.5 rounded-xl border flex flex-col items-center justify-between gap-1 transition-all ${
                    d.hasLog
                      ? 'bg-success-soft border-success-border text-success-text font-bold'
                      : 'bg-bg-subtle border-border-subtle text-text-muted'
                  }`}
                >
                  <span className="text-[10px] truncate">{d.dayLetter}</span>
                  <span className="text-xs sm:text-sm font-bold">{d.dayNum}</span>
                  <span className="text-xs mt-0.5">
                    {d.hasLog ? '✓' : '•'}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className="text-[11px] text-text-muted mt-4 text-center">
            {streakStats.currentStreak > 0 ? `أنت ملتزم لـ ${streakStats.currentStreak} أيام متتالية! استمر 💪` : 'ابدأ اليوم لتبني سلسلتك'}
          </div>
        </div>

        {/* Pain & Comfort Analysis */}
        <div className="bg-bg-surface border border-border-default shadow-[var(--shadow-card)] rounded-2xl p-4 sm:p-6 flex flex-col justify-between min-w-0">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h3 className="text-sm font-bold text-text-primary font-['Tajawal'] flex items-center gap-2">
                <HeartHandshake className="w-4 h-4 text-space-text" />
                مقارنة مستوى الألم قبل وبعد التمارين
              </h3>
              <span className="text-xs text-text-muted">0 = راحة | 10 = ألم</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-bg-subtle border border-border-subtle rounded-2xl p-4 flex items-center justify-between">
                <div>
                  <div className="text-xs text-text-muted">متوسط الألم قبل:</div>
                  <div className="text-2xl font-bold text-warning-text mt-1">{avgPrePain} من 10</div>
                </div>
                <Meh className="w-8 h-8 text-warning-base" />
              </div>

              <div className="bg-bg-subtle border border-border-subtle rounded-2xl p-4 flex items-center justify-between">
                <div>
                  <div className="text-xs text-text-muted">متوسط الراحة بعد:</div>
                  <div className="text-2xl font-bold text-success-text mt-1">{avgPostPain} من 10</div>
                </div>
                <Smile className="w-8 h-8 text-success-base" />
              </div>
            </div>
          </div>

          <p className="text-xs text-text-secondary mt-4 leading-relaxed bg-bg-subtle p-3 rounded-xl border border-border-subtle">
            💡 <strong>ملاحظة:</strong> انخفاض مؤشر الألم بعد التمرين يدل على نجاح تقوية واستطالة العضلات المحيطة بالفقرات.
          </p>
        </div>
      </div>

      {/* Recent Workout Logs */}
      <div className="bg-bg-surface border border-border-default shadow-[var(--shadow-card)] rounded-2xl p-4 sm:p-6">
        <h3 className="text-sm font-bold text-text-primary font-['Tajawal'] mb-4">
          سجل الجلسات السابقة ({workoutLogs.length}):
        </h3>

        {workoutLogs.length === 0 ? (
          <div className="text-center py-8 text-xs text-text-muted">
            لم تسجل أي تمارين بعد. ابدأ أول جلسة اليوم ليظهر إنجازك هنا!
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {workoutLogs.map(log => {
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
                  className="bg-bg-subtle border border-border-subtle rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-text-primary text-sm font-['Tajawal']">{log.routineName}</div>
                    <div className="text-text-muted text-[11px] mt-0.5">{dateStr} · {log.exercisesCompleted}/{log.totalExercises} تمارين · {log.trainingPlanId ? (log.occurrenceId?'موعد مسجل':'تنفيذ إضافي') : 'سجل قديم أو تمرين منفرد'}</div>
                    {log.executionSnapshot && <details className="mt-2 text-text-secondary"><summary className="cursor-pointer">تفاصيل التنفيذ المحفوظة</summary>{log.executionSnapshot.map((e,i)=><p key={i}>{e.arabicName||e.name} · {e.reps?e.reps+' تكرار':e.durationSeconds+' ثانية'} · راحة {e.restAfterSeconds}ث</p>)}</details>}
                    {log.notes && (
                      <div className="text-text-secondary text-[11px] mt-1 bg-bg-surface border border-border-subtle px-2 py-1 rounded-lg">
                        "{log.notes}"
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 self-end sm:self-auto shrink-0">
                    <span className="px-2.5 py-1 rounded-lg bg-bg-surface border border-border-default text-text-secondary font-semibold">
                      ⏱ {log.durationMinutes} دقيقة
                    </span>
                    {log.postPainScore !== undefined && (
                      <span className="px-2.5 py-1 rounded-lg bg-space-soft text-space-text border border-space-border font-semibold">
                        تقييم الألم: {log.postPainScore}/10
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
