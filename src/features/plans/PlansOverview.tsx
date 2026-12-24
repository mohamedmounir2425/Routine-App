import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Target, 
  Milestone, 
  BarChart2, 
  Plus, 
  ArrowRight, 
  Sparkles, 
  Calendar,
  FolderKanban,
  Download
} from 'lucide-react';
import { SpaceShell } from '../../components/layout/SpaceShell';
import { GoalPlan, PlanCategory } from '../../types';
import { 
  getPlans, 
  getPlanMilestones, 
  calculatePlanProgress, 
  createPlan 
} from '../../db/goalPlanQueries';
import { getAllTasks } from '../../db/taskQueries';
import { PLAN_STARTER_TEMPLATES, PlanStarterTemplate } from './planTemplates';
import { PlanModal } from './list/PlanModal';

const CATEGORY_NAMES: Record<PlanCategory, { label: string; icon: string }> = {
  career: { label: 'المهني', icon: '💼' },
  faith: { label: 'الإيماني', icon: '🕌' },
  health: { label: 'الصحي', icon: '🏋️' },
  finance: { label: 'المالي', icon: '💰' },
  personal: { label: 'الشخصي', icon: '🌱' },
};

export const PlansOverview: React.FC = () => {
  const navigate = useNavigate();
  const [plans, setPlans] = useState<GoalPlan[]>([]);
  const [planProgressMap, setPlanProgressMap] = useState<Record<string, number>>({});
  const [planNextMilestoneMap, setPlanNextMilestoneMap] = useState<Record<string, string>>({});
  const [planTaskCountMap, setPlanTaskCountMap] = useState<Record<string, number>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [fetchedPlans, allTasks] = await Promise.all([
        getPlans(),
        getAllTasks(),
      ]);
      setPlans(fetchedPlans);

      const progressMap: Record<string, number> = {};
      const nextMsMap: Record<string, string> = {};
      const taskCountMap: Record<string, number> = {};

      for (const p of fetchedPlans) {
        const [progress, milestones] = await Promise.all([
          calculatePlanProgress(p.id),
          getPlanMilestones(p.id),
        ]);
        progressMap[p.id] = progress;
        const nextMs = milestones.find((m) => !m.isCompleted);
        if (nextMs) {
          nextMsMap[p.id] = nextMs.title;
        }

        const tasksForPlan = allTasks.filter((t) => t.planId === p.id && !t.isCompleted);
        taskCountMap[p.id] = tasksForPlan.length;
      }

      setPlanProgressMap(progressMap);
      setPlanNextMilestoneMap(nextMsMap);
      setPlanTaskCountMap(taskCountMap);
    } catch (err) {
      console.error('Failed to load plans data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const activePlans = useMemo(() => plans.filter((p) => p.status === 'active'), [plans]);
  const completedPlans = useMemo(() => plans.filter((p) => p.status === 'completed'), [plans]);

  const avgProgress = useMemo(() => {
    if (activePlans.length === 0) return 0;
    const sum = activePlans.reduce((acc, p) => acc + (planProgressMap[p.id] || 0), 0);
    return Math.round(sum / activePlans.length);
  }, [activePlans, planProgressMap]);

  const handleApplyTemplate = async (template: PlanStarterTemplate) => {
    const targetDate = new Date();
    targetDate.setMonth(targetDate.getMonth() + 4);

    await createPlan(
      {
        title: template.title,
        category: template.category,
        description: template.description,
        targetDate: targetDate.toISOString().split('T')[0],
        status: 'active',
        color: template.color,
      },
      template.milestones
    );

    await loadData();
  };

  return (
    <SpaceShell
      icon="🎯"
      title="الخطط والرؤية الاستراتيجية"
      subtitle="البوصلة بعيدة المدى: خارطة أهدافك الكبرى مقسمة لمراحل وخطوات قابلة للتحقيق"
      badge={
        <div className="px-3.5 py-1.5 rounded-xl bg-space-soft border border-space-border text-xs font-bold text-space-text flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>{activePlans.length} خطط قيد التنفيذ</span>
        </div>
      }
    >
      <div className="space-y-6 pb-20 text-right font-['Tajawal']">
        {/* Strategic KPIs Header */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-4 border border-border-default space-y-1">
            <span className="text-[11px] text-text-muted font-bold block">خطط نشطة</span>
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-2xl font-black text-space-text font-mono">{activePlans.length}</span>
              <span className="text-[10px] text-text-muted">أهداف كبرى</span>
            </div>
          </div>

          <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-4 border border-border-default space-y-1">
            <span className="text-[11px] text-text-muted font-bold block">متوسط الإنجاز</span>
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-2xl font-black text-info-text font-mono">{avgProgress}%</span>
              <span className="text-[10px] text-text-muted">تقدم تراكمي</span>
            </div>
          </div>

          <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-4 border border-border-default space-y-1">
            <span className="text-[11px] text-text-muted font-bold block">خطط مكتملة</span>
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-2xl font-black text-success-text font-mono">{completedPlans.length}</span>
              <span className="text-[10px] text-text-muted">تم تحقيقها 🎉</span>
            </div>
          </div>

          <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-4 border border-border-default space-y-1">
            <span className="text-[11px] text-text-muted font-bold block">المهام التنفيذية</span>
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-2xl font-black text-warning-text font-mono">
                {Object.values(planTaskCountMap).reduce((a, b) => a + b, 0)}
              </span>
              <span className="text-[10px] text-text-muted">خطوة مرتبطة</span>
            </div>
          </div>
        </div>

        {/* Quick Navigation Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            onClick={() => navigate('/plans/list')}
            className="min-h-11 p-4 rounded-2xl bg-bg-surface hover:bg-bg-surface-elevated border border-border-default hover:border-space-border shadow-[var(--shadow-card)] text-right transition-all group cursor-pointer flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-space-soft text-space-text flex items-center justify-center shrink-0">
                <FolderKanban className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-black text-text-primary group-hover:text-space-text block transition-colors truncate">
                  خططي الاستراتيجية
                </span>
                <span className="text-[10px] text-text-muted block truncate">قائمة الخطط والمراحل والمهام</span>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-text-muted group-hover:text-text-primary transition-colors rotate-180 shrink-0" />
          </button>

          <button
            onClick={() => navigate('/plans/goals')}
            className="min-h-11 p-4 rounded-2xl bg-bg-surface hover:bg-bg-surface-elevated border border-border-default hover:border-space-border shadow-[var(--shadow-card)] text-right transition-all group cursor-pointer flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-info-soft text-info-text flex items-center justify-center shrink-0">
                <Milestone className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-black text-text-primary group-hover:text-info-text block transition-colors truncate">
                  خارطة الأهداف والمراحل
                </span>
                <span className="text-[10px] text-text-muted block truncate">المراحل التسلسلية (Milestones)</span>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-text-muted group-hover:text-text-primary transition-colors rotate-180 shrink-0" />
          </button>

          <button
            onClick={() => navigate('/plans/progress')}
            className="min-h-11 p-4 rounded-2xl bg-bg-surface hover:bg-bg-surface-elevated border border-border-default hover:border-space-border shadow-[var(--shadow-card)] text-right transition-all group cursor-pointer flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-success-soft text-success-text flex items-center justify-center shrink-0">
                <BarChart2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-black text-text-primary group-hover:text-success-text block transition-colors truncate">
                  التقدم والتحليلات
                </span>
                <span className="text-[10px] text-text-muted block truncate">معدلات الإنجاز ومواعيد الاستحقاق</span>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-text-muted group-hover:text-text-primary transition-colors rotate-180 shrink-0" />
          </button>
        </div>

        {/* Active Strategic Plans Section */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Target className="w-5 h-5 text-space-text shrink-0" />
              <h2 className="text-base font-black text-text-primary">الخطط النشطة الحالية</h2>
            </div>
            <button
              onClick={() => setIsPlanModalOpen(true)}
              className="min-h-11 px-4 py-2 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black flex items-center gap-1.5 shadow-lg active:scale-[0.98] transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>خطة جديدة</span>
            </button>
          </div>

          {isLoading ? (
            <div className="text-center py-12 text-text-muted text-xs">
              جاري استخراج الخطط الاستراتيجية...
            </div>
          ) : activePlans.length === 0 ? (
            <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-3xl p-8 border border-border-default text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-space-soft border border-space-border text-space-text flex items-center justify-center mx-auto text-xl">
                🎯
              </div>
              <h3 className="text-sm font-bold text-text-primary">لا توجد خطط نشطة حالياً</h3>
              <p className="text-xs text-text-muted max-w-md mx-auto">
                اختر قالباً من القوالب المقترحة بالأسفل أو أنشئ خطتك الأولى للبدء في تتبع أهدافك الكبرى
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activePlans.map((plan) => {
                const progress = planProgressMap[plan.id] || 0;
                const nextMs = planNextMilestoneMap[plan.id];
                const cat = CATEGORY_NAMES[plan.category] || { label: plan.category, icon: '🎯' };
                const taskCount = planTaskCountMap[plan.id] || 0;

                return (
                  <div
                    key={plan.id}
                    className="bg-bg-surface shadow-[var(--shadow-card)] rounded-3xl p-5 sm:p-6 border border-border-default space-y-4 hover:border-space-border transition-all min-w-0"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2.5 py-0.5 rounded-full bg-bg-subtle text-text-secondary text-[10px] font-bold flex items-center gap-1 border border-border-subtle">
                            <span>{cat.icon}</span>
                            <span>{cat.label}</span>
                          </span>
                          {plan.targetDate && (
                            <span className="text-[10px] text-text-muted flex items-center gap-1 font-mono">
                              <Calendar className="w-3 h-3 text-space-text shrink-0" />
                              <span>{plan.targetDate}</span>
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-black text-text-primary break-words">{plan.title}</h3>
                      </div>

                      <span className="text-lg font-black text-space-text font-mono shrink-0">
                        {progress}%
                      </span>
                    </div>

                    {plan.description && (
                      <p className="text-xs text-text-muted line-clamp-2 break-words">
                        {plan.description}
                      </p>
                    )}

                    {/* Next Milestone Badge */}
                    {nextMs && (
                      <div className="p-3 rounded-2xl bg-space-soft border border-space-border flex flex-wrap sm:flex-nowrap items-center justify-between gap-2">
                        <div className="min-w-0 flex items-center gap-2 flex-1">
                          <Milestone className="w-4 h-4 text-space-text shrink-0" />
                          <div className="min-w-0">
                            <span className="text-[10px] text-space-text font-bold block">
                              المرحلة القادمة:
                            </span>
                            <span className="text-xs text-text-primary font-bold truncate block">
                              {nextMs}
                            </span>
                          </div>
                        </div>
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-bg-surface border border-border-subtle text-text-muted shrink-0">
                          {taskCount} مهام مرتبطة
                        </span>
                      </div>
                    )}

                    {/* Progress Bar */}
                    <div className="space-y-1.5 pt-1">
                      <div className="w-full h-2 rounded-full bg-bg-subtle overflow-hidden">
                        <div
                          className="h-full bg-space-primary transition-all duration-500"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>

                    {/* Footer link */}
                    <div className="flex items-center justify-end pt-1">
                      <button
                        onClick={() => navigate('/plans/list')}
                        className="min-h-11 text-xs font-bold text-space-text hover:opacity-80 flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <span>إدارة الخطة والمراحل</span>
                        <ArrowRight className="w-3.5 h-3.5 rotate-180" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Lightweight Starter Templates Section */}
        <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-3xl p-5 sm:p-6 border border-border-default space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-space-text shrink-0" />
            <h3 className="text-sm font-black text-text-primary">قوالب استراتيجية مقترحة (تفعيل سريع)</h3>
          </div>
          <p className="text-xs text-text-muted">
            قوالب مهيأة بالمراحل الأساسية لتسهيل الانطلاق، يمكنك تعديلها أو إضافة مهام تنفيذية لها بعد التفعيل
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {PLAN_STARTER_TEMPLATES.map((tpl) => (
              <div
                key={tpl.id}
                className="p-4 rounded-2xl bg-bg-subtle border border-border-subtle hover:border-space-border transition-all flex flex-col justify-between space-y-3 group min-w-0"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-2xl">{tpl.icon}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-md bg-bg-surface border border-border-subtle text-text-secondary font-bold">
                      {CATEGORY_NAMES[tpl.category]?.label}
                    </span>
                  </div>
                  <h4 className="text-xs font-black text-text-primary group-hover:text-space-text transition-colors break-words">
                    {tpl.title}
                  </h4>
                  <p className="text-[11px] text-text-muted line-clamp-2 break-words">
                    {tpl.description}
                  </p>
                </div>

                <button
                  onClick={() => handleApplyTemplate(tpl)}
                  className="w-full min-h-11 py-2 rounded-xl bg-space-soft hover:opacity-90 text-space-text border border-space-border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>تفعيل هذا القالب ({tpl.milestones.length} مراحل)</span>
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Modal */}
        <PlanModal
          isOpen={isPlanModalOpen}
          onClose={() => setIsPlanModalOpen(false)}
          onPlanSaved={loadData}
        />
      </div>
    </SpaceShell>
  );
};
