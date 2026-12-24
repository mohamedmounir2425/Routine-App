import React, { useState, useEffect, useMemo } from 'react';
import { 
  Plus, 
  Milestone as MilestoneIcon, 
  Check, 
  Trash2, 
  Edit3, 
  Calendar, 
  ChevronDown, 
  ChevronUp, 
  FolderKanban,
  Sparkles,
  Link as LinkIcon
} from 'lucide-react';
import { SpaceShell } from '../../../components/layout/SpaceShell';
import { GoalPlan, PlanMilestone, LifeTask, PlanCategory, LifeSpaceId } from '../../../types';
import { 
  getPlans, 
  getPlanMilestones, 
  calculatePlanProgress, 
  deletePlan,
  toggleMilestoneCompletion,
  deleteMilestone
} from '../../../db/goalPlanQueries';
import { getAllTasks, toggleTaskCompletion, deleteTask } from '../../../db/taskQueries';
import { PlanModal } from './PlanModal';
import { MilestoneModal } from '../goals/MilestoneModal';
import { PlanTaskModal } from './PlanTaskModal';

const CATEGORY_MAP: Record<PlanCategory, { label: string; icon: string }> = {
  career: { label: 'المهني', icon: '💼' },
  faith: { label: 'الإيماني', icon: '🕌' },
  health: { label: 'الصحي', icon: '🏋️' },
  finance: { label: 'المالي', icon: '💰' },
  personal: { label: 'الشخصي', icon: '🌱' },
};

const SPACE_BADGES: Record<LifeSpaceId, { label: string; color: string }> = {
  work: { label: 'العمل', color: 'bg-info-soft text-info-text border-info-border' },
  health: { label: 'الصحة', color: 'bg-success-soft text-success-text border-success-border' },
  worship: { label: 'العبادات', color: 'bg-success-soft text-success-text border-success-border' },
  home: { label: 'المنزل', color: 'bg-warning-soft text-warning-text border-warning-border' },
  plans: { label: 'الخطط', color: 'bg-space-soft text-space-text border-space-border' },
};

export const PlansListView: React.FC = () => {
  const [plans, setPlans] = useState<GoalPlan[]>([]);
  const [milestonesMap, setMilestonesMap] = useState<Record<string, PlanMilestone[]>>({});
  const [tasksMap, setTasksMap] = useState<Record<string, LifeTask[]>>({});
  const [progressMap, setProgressMap] = useState<Record<string, number>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'all' | 'active' | 'paused' | 'completed'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [expandedPlans, setExpandedPlans] = useState<Record<string, boolean>>({});

  // Modals
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<GoalPlan | null>(null);

  const [isMilestoneModalOpen, setIsMilestoneModalOpen] = useState(false);
  const [targetPlanForMilestone, setTargetPlanForMilestone] = useState<string | undefined>(undefined);

  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [targetPlanForTask, setTargetPlanForTask] = useState<GoalPlan | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [fetchedPlans, allTasks] = await Promise.all([
        getPlans(),
        getAllTasks(),
      ]);
      setPlans(fetchedPlans);

      const msMap: Record<string, PlanMilestone[]> = {};
      const tMap: Record<string, LifeTask[]> = {};
      const pMap: Record<string, number> = {};

      for (const p of fetchedPlans) {
        const [ms, prog] = await Promise.all([
          getPlanMilestones(p.id),
          calculatePlanProgress(p.id),
        ]);
        msMap[p.id] = ms;
        pMap[p.id] = prog;
        tMap[p.id] = allTasks.filter((t) => t.planId === p.id);
      }

      setMilestonesMap(msMap);
      setProgressMap(pMap);
      setTasksMap(tMap);
    } catch (err) {
      console.error('Failed to load plans list:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const toggleExpand = (planId: string) => {
    setExpandedPlans((prev) => ({ ...prev, [planId]: !prev[planId] }));
  };

  const filteredPlans = useMemo(() => {
    return plans.filter((p) => {
      if (activeTab !== 'all' && p.status !== activeTab) return false;
      if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
      return true;
    });
  }, [plans, activeTab, selectedCategory]);

  const handleToggleMilestone = async (milestoneId: string) => {
    await toggleMilestoneCompletion(milestoneId);
    await loadData();
  };

  const handleDeleteMilestone = async (milestoneId: string) => {
    if (window.confirm('هل أنت متأكد من حذف هذه المرحلة؟')) {
      await deleteMilestone(milestoneId);
      await loadData();
    }
  };

  const handleToggleTask = async (taskId: string) => {
    await toggleTaskCompletion(taskId);
    await loadData();
  };

  const handleDeleteTask = async (taskId: string) => {
    if (window.confirm('هل أنت متأكد من حذف هذه المهمة؟')) {
      await deleteTask(taskId);
      await loadData();
    }
  };

  const handleDeletePlan = async (planId: string) => {
    if (window.confirm('هل أنت متأكد من حذف هذه الخطة وجميع مراحلها؟')) {
      await deletePlan(planId);
      await loadData();
    }
  };

  return (
    <SpaceShell
      icon="🎯"
      title="خططي الاستراتيجية"
      subtitle="إدارة الخطط، تفصيل المراحل والمستهدفات، وربط المهام التنفيذية عبر كافة مجالات الحياة"
      badge={
        <div className="px-3.5 py-1.5 rounded-xl bg-space-soft border border-space-border text-xs font-bold text-space-text flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>{plans.length} خطط مسجلة</span>
        </div>
      }
    >
      <div className="space-y-6 pb-20 text-right font-['Tajawal']">
        {/* Controls Header: Status Tabs + Category Filter + New Plan Button */}
        <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-3xl p-5 sm:p-6 border border-border-default space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            {/* Status Filter Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-1 no-scrollbar text-xs">
              <button
                onClick={() => setActiveTab('all')}
                className={`min-h-11 px-3.5 py-2 rounded-xl font-bold transition-all cursor-pointer shrink-0 border ${
                  activeTab === 'all'
                    ? 'bg-space-soft text-space-text border-space-border'
                    : 'bg-bg-subtle text-text-muted hover:text-text-primary border-transparent'
                }`}
              >
                الكل ({plans.length})
              </button>
              <button
                onClick={() => setActiveTab('active')}
                className={`min-h-11 px-3.5 py-2 rounded-xl font-bold transition-all cursor-pointer shrink-0 border ${
                  activeTab === 'active'
                    ? 'bg-space-soft text-space-text border-space-border'
                    : 'bg-bg-subtle text-text-muted hover:text-text-primary border-transparent'
                }`}
              >
                النشطة ({plans.filter((p) => p.status === 'active').length})
              </button>
              <button
                onClick={() => setActiveTab('paused')}
                className={`min-h-11 px-3.5 py-2 rounded-xl font-bold transition-all cursor-pointer shrink-0 border ${
                  activeTab === 'paused'
                    ? 'bg-space-soft text-space-text border-space-border'
                    : 'bg-bg-subtle text-text-muted hover:text-text-primary border-transparent'
                }`}
              >
                المعلقة ({plans.filter((p) => p.status === 'paused').length})
              </button>
              <button
                onClick={() => setActiveTab('completed')}
                className={`min-h-11 px-3.5 py-2 rounded-xl font-bold transition-all cursor-pointer shrink-0 border ${
                  activeTab === 'completed'
                    ? 'bg-space-soft text-space-text border-space-border'
                    : 'bg-bg-subtle text-text-muted hover:text-text-primary border-transparent'
                }`}
              >
                المكتملة ({plans.filter((p) => p.status === 'completed').length})
              </button>
            </div>

            {/* New Plan Button */}
            <button
              onClick={() => {
                setEditingPlan(null);
                setIsPlanModalOpen(true);
              }}
              className="min-h-11 px-5 py-2.5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] transition-all cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>خطة جديدة</span>
            </button>
          </div>

          {/* Category Pills */}
          <div className="flex items-center gap-2 overflow-x-auto max-w-full pb-1 no-scrollbar text-xs border-t border-border-subtle pt-3">
            <span className="text-[11px] text-text-muted font-bold shrink-0">المجال:</span>
            <button
              onClick={() => setSelectedCategory('all')}
              className={`min-h-11 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 border ${
                selectedCategory === 'all'
                  ? 'bg-space-soft text-space-text border-space-border'
                  : 'bg-bg-subtle text-text-muted hover:text-text-primary border-transparent'
              }`}
            >
              جميع المجالات
            </button>
            {Object.entries(CATEGORY_MAP).map(([key, cat]) => (
              <button
                key={key}
                onClick={() => setSelectedCategory(key)}
                className={`min-h-11 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 flex items-center gap-1 border ${
                  selectedCategory === key
                    ? 'bg-space-soft text-space-text border-space-border'
                    : 'bg-bg-subtle text-text-muted hover:text-text-primary border-transparent'
                }`}
              >
                <span>{cat.icon}</span>
                <span>{cat.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Plans List */}
        {isLoading ? (
          <div className="text-center py-12 text-text-muted text-xs">
            جاري تحميل الخطط الاستراتيجية...
          </div>
        ) : filteredPlans.length === 0 ? (
          <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-3xl p-10 border border-border-default text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-space-soft border border-space-border flex items-center justify-center mx-auto text-xl text-space-text">
              <FolderKanban className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-text-primary">لا توجد خطط تطابق هذا الفلتر</h3>
            <p className="text-xs text-text-muted max-w-sm mx-auto">
              أنشئ خطة جديدة لتحديد أهدافك الكبرى وتقسيمها لمراحل تسلسلية
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredPlans.map((plan) => {
              const milestones = milestonesMap[plan.id] || [];
              const tasks = tasksMap[plan.id] || [];
              const progress = progressMap[plan.id] || 0;
              const isExpanded = !!expandedPlans[plan.id];
              const cat = CATEGORY_MAP[plan.category] || { label: plan.category, icon: '🎯' };

              return (
                <div
                  key={plan.id}
                  className="bg-bg-surface shadow-[var(--shadow-card)] rounded-3xl p-5 sm:p-6 border border-border-default space-y-4 hover:border-space-border transition-all min-w-0"
                >
                  {/* Top Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded-md bg-bg-subtle text-text-secondary text-[10px] font-bold flex items-center gap-1 border border-border-subtle">
                          <span>{cat.icon}</span>
                          <span>{cat.label}</span>
                        </span>
                        <h3 className="text-base font-black text-text-primary break-words">{plan.title}</h3>
                        {plan.status !== 'active' && (
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                              plan.status === 'paused'
                                ? 'bg-warning-soft text-warning-text border-warning-border'
                                : 'bg-success-soft text-success-text border-success-border'
                            }`}
                          >
                            {plan.status === 'paused' ? 'معلقة' : 'مكتملة'}
                          </span>
                        )}
                      </div>
                      {plan.description && (
                        <p className="text-xs text-text-muted max-w-2xl break-words">{plan.description}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0 self-end sm:self-center">
                      {plan.targetDate && (
                        <span className="text-[10px] text-text-muted bg-bg-subtle px-2.5 py-1.5 rounded-xl flex items-center gap-1 border border-border-subtle font-mono">
                          <Calendar className="w-3 h-3 text-space-text shrink-0" />
                          <span>{plan.targetDate}</span>
                        </span>
                      )}
                      <button
                        onClick={() => {
                          setEditingPlan(plan);
                          setIsPlanModalOpen(true);
                        }}
                        className="min-w-11 min-h-11 p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-subtle flex items-center justify-center transition-colors cursor-pointer"
                        title="تعديل الخطة"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeletePlan(plan.id)}
                        className="min-w-11 min-h-11 p-2 rounded-xl text-text-muted hover:text-danger-text hover:bg-danger-soft flex items-center justify-center transition-colors cursor-pointer"
                        title="حذف الخطة"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Progress Bar & Quick Toggle */}
                  <div className="space-y-1.5 pt-1 border-t border-border-subtle">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-muted">
                      <button
                        onClick={() => toggleExpand(plan.id)}
                        className="min-h-11 flex items-center gap-1.5 text-text-secondary hover:text-space-text font-bold transition-colors cursor-pointer"
                      >
                        <span>
                          تفاصيل الخطة ({milestones.length} مراحل · {tasks.length} مهام)
                        </span>
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                      <span className="font-bold text-space-text">{progress}% مكتمل (ديناميكي)</span>
                    </div>

                    <div className="w-full h-2 rounded-full bg-bg-subtle overflow-hidden">
                      <div
                        className="h-full bg-space-primary transition-all duration-500"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>

                  {/* Expandable Section: Milestones & Linked Tasks */}
                  {isExpanded && (
                    <div className="pt-3 space-y-5 border-t border-border-subtle">
                      {/* Milestones Subsection */}
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-text-secondary flex items-center gap-1.5">
                            <MilestoneIcon className="w-4 h-4 text-space-text shrink-0" />
                            <span>المراحل الاستراتيجية (Milestones)</span>
                          </span>
                          <button
                            onClick={() => {
                              setTargetPlanForMilestone(plan.id);
                              setIsMilestoneModalOpen(true);
                            }}
                            className="min-h-11 px-3 py-1.5 rounded-xl bg-space-soft hover:opacity-90 text-space-text border border-space-border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>إضافة مرحلة</span>
                          </button>
                        </div>

                        {milestones.length === 0 ? (
                          <div className="p-3 rounded-xl bg-bg-subtle border border-border-subtle text-center text-xs text-text-muted">
                            لا توجد مراحل مسجلة لهذه الخطة بعد. أضف المرحلة الأولى!
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {milestones.map((ms) => (
                              <div
                                key={ms.id}
                                className={`p-3 rounded-xl border flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 text-xs transition-all ${
                                  ms.isCompleted
                                    ? 'bg-success-soft/40 border-success-border text-text-muted'
                                    : 'bg-bg-subtle border-border-subtle text-text-primary'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  <button
                                    onClick={() => handleToggleMilestone(ms.id)}
                                    className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 cursor-pointer transition-all ${
                                      ms.isCompleted
                                        ? 'bg-success-base border-success-base text-on-accent'
                                        : 'border-border-strong hover:border-space-primary'
                                    }`}
                                  >
                                    {ms.isCompleted && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                  </button>
                                  <span className="w-5 h-5 rounded bg-bg-surface border border-border-subtle text-text-secondary text-[10px] font-bold font-mono flex items-center justify-center shrink-0">
                                    {ms.order}
                                  </span>
                                  <span className={`font-bold truncate ${ms.isCompleted ? 'line-through opacity-75' : ''}`}>
                                    {ms.title}
                                  </span>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  {ms.targetDate && (
                                    <span className="text-[10px] text-text-muted font-mono">
                                      {ms.targetDate}
                                    </span>
                                  )}
                                  <button
                                    onClick={() => handleDeleteMilestone(ms.id)}
                                    className="min-w-11 min-h-11 p-2 rounded-xl text-text-muted hover:text-danger-text hover:bg-danger-soft flex items-center justify-center transition-colors cursor-pointer"
                                    title="حذف المرحلة"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Linked Tasks Subsection */}
                      <div className="space-y-2.5 pt-2 border-t border-border-subtle">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-text-secondary flex items-center gap-1.5">
                            <LinkIcon className="w-4 h-4 text-info-text shrink-0" />
                            <span>المهام التنفيذية المرتبطة (Tasks Linked to Plan)</span>
                          </span>
                          <button
                            onClick={() => {
                              setTargetPlanForTask(plan);
                              setIsTaskModalOpen(true);
                            }}
                            className="min-h-11 px-3 py-1.5 rounded-xl bg-info-soft hover:opacity-90 text-info-text border border-info-border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>ربط مهمة تنفيذية</span>
                          </button>
                        </div>

                        {tasks.length === 0 ? (
                          <div className="p-3 rounded-xl bg-bg-subtle border border-border-subtle text-center text-xs text-text-muted">
                            لا توجد مهام تنفيذية مرتبطة. اربط مهمة من مساحة العمل أو الصحة لتظهر في Today!
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {tasks.map((task) => {
                              const spaceBadge = SPACE_BADGES[task.spaceId] || { label: task.spaceId, color: 'bg-bg-subtle text-text-secondary border-border-default' };

                              return (
                                <div
                                  key={task.id}
                                  className={`p-3 rounded-xl border flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 text-xs transition-all ${
                                    task.isCompleted
                                      ? 'bg-bg-canvas border-border-subtle text-text-muted opacity-75'
                                      : 'bg-bg-subtle border-border-subtle text-text-primary'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0 flex-1 flex-wrap sm:flex-nowrap">
                                    <button
                                      onClick={() => handleToggleTask(task.id)}
                                      className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 cursor-pointer transition-all ${
                                        task.isCompleted
                                          ? 'bg-success-base border-success-base text-on-accent'
                                          : 'border-border-strong hover:border-space-primary'
                                      }`}
                                    >
                                      {task.isCompleted && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                    </button>
                                    <span className={`font-bold truncate ${task.isCompleted ? 'line-through opacity-75' : ''}`}>
                                      {task.title}
                                    </span>
                                    <span className={`px-2 py-0.5 rounded-md text-[9px] font-bold border shrink-0 ${spaceBadge.color}`}>
                                      {spaceBadge.label}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0">
                                    {task.dueDate && (
                                      <span className="text-[10px] text-text-muted font-mono">
                                        {task.dueDate}
                                      </span>
                                    )}
                                    <button
                                      onClick={() => handleDeleteTask(task.id)}
                                      className="min-w-11 min-h-11 p-2 rounded-xl text-text-muted hover:text-danger-text hover:bg-danger-soft flex items-center justify-center transition-colors cursor-pointer"
                                      title="حذف المهمة"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Modals */}
        <PlanModal
          isOpen={isPlanModalOpen}
          onClose={() => setIsPlanModalOpen(false)}
          onPlanSaved={loadData}
          initialPlan={editingPlan}
        />

        <MilestoneModal
          isOpen={isMilestoneModalOpen}
          onClose={() => setIsMilestoneModalOpen(false)}
          onMilestoneSaved={loadData}
          plans={plans}
          defaultPlanId={targetPlanForMilestone}
        />

        {targetPlanForTask && (
          <PlanTaskModal
            isOpen={isTaskModalOpen}
            onClose={() => setIsTaskModalOpen(false)}
            onTaskSaved={loadData}
            plan={targetPlanForTask}
          />
        )}
      </div>
    </SpaceShell>
  );
};
