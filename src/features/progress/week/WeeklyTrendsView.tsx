import React, { useState, useEffect } from 'react';
import { 
  TrendingUp, 
  Flame, 
  Dumbbell, 
  CheckCircle2, 
  Timer, 
  Calendar
} from 'lucide-react';
import { ProgressNavTabs } from '../components/ProgressNavTabs';
import { WeeklyProgressMatrix } from '../progressTypes';
import { getWeeklyProgress } from '../progressAggregator';

export const WeeklyTrendsView: React.FC = () => {
  const [matrix, setMatrix] = useState<WeeklyProgressMatrix | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const data = await getWeeklyProgress();
        setMatrix(data);
      } catch (err) {
        console.error('Failed to load weekly progress:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading || !matrix) {
    return (
      <div className="space-y-6 animate-in fade-in duration-300 w-full text-right font-['Tajawal'] pb-20">
        <div className="flex flex-col gap-1 pb-3 border-b border-border-subtle">
          <h1 className="text-2xl font-black text-text-primary">الاتجاه الأسبوعي</h1>
          <p className="text-xs text-text-muted">تحليل الاستمرارية والتناسق على مدار الأسبوع</p>
        </div>
        <ProgressNavTabs />
        <div className="py-20 flex flex-col items-center justify-center space-y-3">
          <div className="w-8 h-8 border-4 border-space-soft border-t-space-primary rounded-full animate-spin" />
          <p className="text-xs text-text-muted">جاري تجميع الاتجاهات الأسبوعية التراكمية...</p>
        </div>
      </div>
    );
  }

  const { days, averageScore, bestDay, totalWorkouts, totalTasksCompleted, totalFocusMinutes } = matrix;

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-300 w-full text-right font-['Tajawal'] pb-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-subtle">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-2xl">📈</span>
            <h1 className="text-xl sm:text-2xl font-black text-text-primary tracking-tight">
              الاتجاه الأسبوعي
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-text-muted">
            متابعة ثبات الأداء وعاداتك على مدار الأيام الـ 7 الماضية
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="px-3 py-1.5 rounded-xl bg-space-soft border border-space-border text-xs font-bold text-space-text flex items-center gap-1.5">
            <Flame className="w-4 h-4" />
            <span>متوسط الأسبوع: {averageScore}%</span>
          </div>
        </div>
      </div>

      {/* Nav Tabs */}
      <ProgressNavTabs />

      {/* Weekly Aggregated Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-4 border border-border-default space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] text-text-muted font-bold truncate">متوسط الالتزام اليومي</span>
            <TrendingUp className="w-4 h-4 text-success-text shrink-0" />
          </div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-2xl font-black text-success-text font-mono">{averageScore}%</span>
            <span className="text-[10px] text-text-muted">خلال 7 أيام</span>
          </div>
        </div>

        <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-4 border border-border-default space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] text-text-muted font-bold truncate">التمارين المنجزة</span>
            <Dumbbell className="w-4 h-4 text-warning-text shrink-0" />
          </div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-2xl font-black text-warning-text font-mono">{totalWorkouts}</span>
            <span className="text-[10px] text-text-muted">جلسة تدريبية</span>
          </div>
        </div>

        <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-4 border border-border-default space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] text-text-muted font-bold truncate">المهام المنجزة</span>
            <CheckCircle2 className="w-4 h-4 text-info-text shrink-0" />
          </div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-2xl font-black text-info-text font-mono">{totalTasksCompleted}</span>
            <span className="text-[10px] text-text-muted">مهمة مكتملة</span>
          </div>
        </div>

        <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-4 border border-border-default space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] text-text-muted font-bold truncate">دقائق التركيز العميق</span>
            <Timer className="w-4 h-4 text-space-text shrink-0" />
          </div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-2xl font-black text-space-text font-mono">{totalFocusMinutes}</span>
            <span className="text-[10px] text-text-muted">دقيقة تركيز</span>
          </div>
        </div>
      </div>

      {/* 7-Day Performance Bar Chart */}
      <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-3xl p-5 sm:p-7 border border-border-default space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-text-primary flex items-center gap-2">
              <Calendar className="w-4 h-4 text-space-text" />
              <span>مخطط نقاط التنفيذ اليومي عبر الأسبوع</span>
            </h3>
            <p className="text-xs text-text-muted mt-1">
              مقارنة الإنجاز المركب لكل يوم من الأيام السبعة الماضية
            </p>
          </div>

          {bestDay && (
            <span className="px-3 py-1 rounded-xl bg-success-soft border border-success-border text-success-text text-xs font-bold hidden sm:inline">
              اليوم الأفضل: {bestDay.dayNameAr} ({bestDay.overallScore}%)
            </span>
          )}
        </div>

        {/* Visual Columns */}
        <div className="flex items-end justify-between gap-1.5 sm:gap-4 h-48 pt-4 px-1">
          {days.map((d) => (
            <div key={d.date} className="flex-1 flex flex-col items-center gap-2 h-full justify-end group min-w-0">
              <span className="text-[10px] sm:text-xs font-mono font-bold text-text-secondary group-hover:text-space-text transition-colors">
                {d.overallScore}%
              </span>

              <div className="w-full max-w-[48px] rounded-2xl bg-bg-subtle overflow-hidden h-full flex items-end p-1">
                <div
                  className="w-full rounded-xl bg-space-primary transition-all duration-500 group-hover:opacity-100 opacity-85"
                  style={{ height: `${Math.max(12, d.overallScore)}%` }}
                />
              </div>

              <div className="text-center max-w-full">
                <span className="text-[10px] sm:text-xs font-bold text-text-primary block truncate">{d.dayNameAr}</span>
                <span className="text-[9px] sm:text-[10px] text-text-muted font-mono block">{d.date.slice(5)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Detailed Day-by-Day Activity Breakdown */}
      <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-5 border border-border-default space-y-4">
        <h3 className="text-sm font-bold text-text-primary">تفصيل أنشطة كل يوم</h3>

        <div className="divide-y divide-border-subtle">
          {days.map((day) => (
            <div key={day.date} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-bg-subtle border border-border-subtle flex items-center justify-center font-bold text-xs text-text-primary shrink-0">
                  {day.dayNameAr.slice(0, 3)}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-text-primary">{day.dayNameAr}</span>
                    <span className="text-[10px] text-text-muted font-mono">{day.date}</span>
                  </div>
                  <span className="text-[11px] text-text-muted">
                    العبادات: {day.worshipScore}% • التمارين: {day.workoutsCount} • المهام: {day.completedTasksCount}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 self-end sm:self-auto shrink-0">
                <span className="text-base font-black font-mono text-space-text">
                  {day.overallScore}%
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
