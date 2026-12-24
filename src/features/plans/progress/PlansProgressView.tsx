import React, { useState, useEffect, useMemo } from 'react';
import { 
  BarChart2, 
  Target, 
  Milestone, 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  Layers, 
  ArrowUpRight,
  TrendingUp,
  Calendar
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { GoalPlan, PlanMilestone, LifeTask } from '../../../types';
import { db } from '../../../db/database';
import { getPlans, calculatePlanProgress } from '../../../db/goalPlanQueries';
import { SpaceShell } from '../../../components/layout/SpaceShell';
import { getLocalDateString } from '../../../utils/dateUtils';

export const PlansProgressView: React.FC = () => {
  const navigate = useNavigate();
  const [plans, setPlans] = useState<GoalPlan[]>([]);
  const [milestones, setMilestones] = useState<PlanMilestone[]>([]);
  const [tasks, setTasks] = useState<LifeTask[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  const todayStr = useMemo(() => getLocalDateString(), []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [allPlans, allMilestones, allPlanTasks] = await Promise.all([
        getPlans(),
        db.planMilestones.toArray(),
        db.tasks.filter((t) => Boolean(t.planId)).toArray(),
      ]);

      setPlans(allPlans);
      setMilestones(allMilestones);
      setTasks(allPlanTasks);

      // Compute derived progress dynamically
      const progressEntries = await Promise.all(
        allPlans.map(async (p) => {
          const score = await calculatePlanProgress(p.id);
          return [p.id, score] as const;
        })
      );
      setProgressMap(Object.fromEntries(progressEntries));
    } catch (err) {
      console.error('Failed to load plans progress data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Aggregated KPI metrics
  const activePlans = useMemo(() => plans.filter((p) => p.status === 'active'), [plans]);
  const completedPlans = useMemo(() => plans.filter((p) => p.status === 'completed'), [plans]);

  const avgProgress = useMemo(() => {
    if (plans.length === 0) return 0;
    const total = plans.reduce((sum, p) => sum + (progressMap[p.id] || 0), 0);
    return Math.round(total / plans.length);
  }, [plans, progressMap]);

  const totalMilestones = milestones.length;
  const completedMilestones = useMemo(
    () => milestones.filter((m) => m.isCompleted).length,
    [milestones]
  );
  const milestoneCompletionRate = totalMilestones > 0 
    ? Math.round((completedMilestones / totalMilestones) * 100) 
    : 0;

  const totalTasks = tasks.length;
  const completedTasks = useMemo(
    () => tasks.filter((t) => t.isCompleted).length,
    [tasks]
  );
  const taskCompletionRate = totalTasks > 0
    ? Math.round((completedTasks / totalTasks) * 100)
    : 0;

  // Overdue milestones: targetDate < todayStr && !isCompleted
  const overdueMilestones = useMemo(() => {
    return milestones.filter((m) => !m.isCompleted && m.targetDate && m.targetDate < todayStr);
  }, [milestones, todayStr]);

  // Upcoming milestones: targetDate >= todayStr && !isCompleted (within next 30 days)
  const upcomingMilestones = useMemo(() => {
    return milestones
      .filter((m) => !m.isCompleted && m.targetDate && m.targetDate >= todayStr)
      .sort((a, b) => (a.targetDate! > b.targetDate! ? 1 : -1))
      .slice(0, 5);
  }, [milestones, todayStr]);

  // Category Breakdown
  const categoryStats = useMemo(() => {
    const map: Record<string, { total: number; progressSum: number }> = {};
    for (const p of plans) {
      const cat = p.category || 'عام';
      if (!map[cat]) {
        map[cat] = { total: 0, progressSum: 0 };
      }
      map[cat].total += 1;
      map[cat].progressSum += progressMap[p.id] || 0;
    }

    return Object.entries(map).map(([category, data]) => ({
      category,
      count: data.total,
      avg: Math.round(data.progressSum / data.total),
    }));
  }, [plans, progressMap]);

  return (
    <SpaceShell
      icon="🎯"
      title="تقدم الخطط والأهداف"
      subtitle="تحليلات استراتيجية ومتابعة دقيقة لمراحل تحقيق أهدافك الكبرى"
      badge={
        <div className="px-3.5 py-1.5 rounded-xl bg-space-soft border border-space-border text-xs font-bold text-space-text flex items-center gap-1.5">
          <TrendingUp className="w-4 h-4 shrink-0" />
          <span>متوسط الإنجاز {avgProgress}%</span>
        </div>
      }
    >
      <div className="space-y-6 pb-20 text-right font-['Tajawal']">
        {/* KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-4 border border-border-default space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-text-muted font-bold truncate">متوسط إنجاز الخطط</span>
              <TrendingUp className="w-4 h-4 text-space-text shrink-0" />
            </div>
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-2xl font-black text-space-text font-mono">{avgProgress}%</span>
              <span className="text-[10px] text-text-muted">لكافة الخطط</span>
            </div>
          </div>

          <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-4 border border-border-default space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-text-muted font-bold truncate">المراحل المنجزة</span>
              <Milestone className="w-4 h-4 text-info-text shrink-0" />
            </div>
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-2xl font-black text-info-text font-mono">
                {completedMilestones}/{totalMilestones}
              </span>
              <span className="text-[10px] text-text-muted">({milestoneCompletionRate}%)</span>
            </div>
          </div>

          <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-4 border border-border-default space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-text-muted font-bold truncate">المهام التنفيذية</span>
              <CheckCircle2 className="w-4 h-4 text-success-text shrink-0" />
            </div>
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-2xl font-black text-success-text font-mono">
                {completedTasks}/{totalTasks}
              </span>
              <span className="text-[10px] text-text-muted">({taskCompletionRate}%)</span>
            </div>
          </div>

          <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-4 border border-border-default space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-text-muted font-bold truncate">حالة الخطط</span>
              <Layers className="w-4 h-4 text-warning-text shrink-0" />
            </div>
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-2xl font-black text-warning-text font-mono">{activePlans.length}</span>
              <span className="text-[10px] text-text-muted">نشطة / {completedPlans.length} مكتملة</span>
            </div>
          </div>
        </div>

        {/* Overdue Milestones Alert (if any) */}
        {overdueMilestones.length > 0 && (
          <div className="rounded-2xl p-4 bg-danger-soft border border-danger-border space-y-3">
            <div className="flex items-center gap-2 text-danger-text font-bold text-sm">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>مراحل استراتيجية تجاوزت تاريخها المستهدف ({overdueMilestones.length})</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {overdueMilestones.map((m) => {
                const plan = plans.find((p) => p.id === m.planId);
                return (
                  <div
                    key={m.id}
                    className="p-3 rounded-xl bg-bg-surface border border-danger-border flex items-center justify-between gap-2 min-w-0"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-text-primary truncate">{m.title}</p>
                      <p className="text-[10px] text-text-muted mt-0.5 truncate">
                        الخطة: {plan?.title || 'خطة عامة'}
                      </p>
                    </div>
                    <span className="text-[10px] text-danger-text font-mono shrink-0 px-2 py-0.5 rounded bg-danger-soft border border-danger-border">
                      {m.targetDate}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Categories Distribution & Upcoming Targets */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Categories Progress */}
          <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-5 border border-border-default space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-text-primary flex items-center gap-2 min-w-0">
                <BarChart2 className="w-4 h-4 text-space-text shrink-0" />
                <span className="truncate">إنجاز الخطط حسب التصنيف</span>
              </h3>
              <span className="text-xs text-text-muted shrink-0">{categoryStats.length} تصنيفات</span>
            </div>

            {categoryStats.length === 0 ? (
              <p className="text-xs text-text-muted text-center py-6">لا توجد تصنيفات بعد</p>
            ) : (
              <div className="space-y-3">
                {categoryStats.map((item) => (
                  <div key={item.category} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-text-secondary font-medium truncate">
                        {item.category} ({item.count} خطط)
                      </span>
                      <span className="font-mono text-space-text font-bold shrink-0">{item.avg}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-bg-subtle overflow-hidden">
                      <div
                        className="h-full rounded-full bg-space-primary transition-all duration-300"
                        style={{ width: `${item.avg}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Upcoming Milestones Targets */}
          <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-5 border border-border-default space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-text-primary flex items-center gap-2 min-w-0">
                <Clock className="w-4 h-4 text-info-text shrink-0" />
                <span className="truncate">المراحل القادمة المستهدفة</span>
              </h3>
              <button
                onClick={() => navigate('/plans/goals')}
                className="min-h-11 text-xs text-info-text hover:opacity-80 font-bold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <span>عرض الكل</span>
                <ArrowUpRight className="w-3.5 h-3.5 rtl:-scale-x-100" />
              </button>
            </div>

            {upcomingMilestones.length === 0 ? (
              <p className="text-xs text-text-muted text-center py-6">لا توجد مراحل قادمة محددة بتاريخ</p>
            ) : (
              <div className="space-y-2">
                {upcomingMilestones.map((m) => {
                  const plan = plans.find((p) => p.id === m.planId);
                  return (
                    <div
                      key={m.id}
                      className="p-2.5 rounded-xl bg-bg-subtle border border-border-subtle flex items-center justify-between gap-2 min-w-0"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-text-primary truncate">{m.title}</p>
                        <p className="text-[10px] text-text-muted mt-0.5 truncate">
                          الخطة: {plan?.title || 'خطة عامة'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Calendar className="w-3.5 h-3.5 text-info-text" />
                        <span className="text-[10px] text-info-text font-mono">{m.targetDate}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Detailed Plan Comparison Table / Cards */}
        <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-5 border border-border-default space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-text-primary flex items-center gap-2 min-w-0">
              <Target className="w-4 h-4 text-space-text shrink-0" />
              <span className="truncate">متابعة تفصيلية لجميع الخطط</span>
            </h3>
            <button
              onClick={() => navigate('/plans/list')}
              className="min-h-11 text-xs text-space-text hover:opacity-80 font-bold flex items-center gap-1 cursor-pointer shrink-0"
            >
              <span>إدارة الخطط</span>
              <ArrowUpRight className="w-3.5 h-3.5 rtl:-scale-x-100" />
            </button>
          </div>

          {loading ? (
            <p className="text-xs text-text-muted text-center py-8">جاري تحميل إحصائيات التقدم...</p>
          ) : plans.length === 0 ? (
            <p className="text-xs text-text-muted text-center py-8">لا توجد خطط مسجلة بعد</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {plans.map((plan) => {
                const prog = progressMap[plan.id] || 0;
                const planMilestones = milestones.filter((m) => m.planId === plan.id);
                const completedMs = planMilestones.filter((m) => m.isCompleted).length;
                const planTasks = tasks.filter((t) => t.planId === plan.id);
                const completedTk = planTasks.filter((t) => t.isCompleted).length;

                return (
                  <div
                    key={plan.id}
                    className="p-4 rounded-xl bg-bg-subtle border border-border-default hover:border-space-border transition-all space-y-3 min-w-0"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-space-soft text-space-text border border-space-border">
                            {plan.category || 'عام'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                              plan.status === 'completed'
                                ? 'bg-success-soft text-success-text border-success-border'
                                : plan.status === 'paused'
                                ? 'bg-warning-soft text-warning-text border-warning-border'
                                : 'bg-info-soft text-info-text border-info-border'
                            }`}
                          >
                            {plan.status === 'completed'
                              ? 'مكتملة'
                              : plan.status === 'paused'
                              ? 'متوقفة مؤقتاً'
                              : 'قيد التنفيذ'}
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-text-primary break-words">{plan.title}</h4>
                      </div>

                      <span className="text-lg font-black text-space-text font-mono shrink-0">
                        {prog}%
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div className="h-2 rounded-full bg-bg-canvas overflow-hidden">
                      <div
                        className="h-full rounded-full bg-space-primary transition-all duration-300"
                        style={{ width: `${prog}%` }}
                      />
                    </div>

                    {/* Meta stats */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-muted pt-1 border-t border-border-subtle">
                      <span className="flex items-center gap-1">
                        <Milestone className="w-3.5 h-3.5 text-info-text" />
                        {completedMs}/{planMilestones.length} مراحل
                      </span>
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-success-text" />
                        {completedTk}/{planTasks.length} مهام
                      </span>
                      {plan.targetDate && (
                        <span className="flex items-center gap-1 font-mono text-[10px]">
                          <Calendar className="w-3 h-3 text-text-muted" />
                          {plan.targetDate}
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
