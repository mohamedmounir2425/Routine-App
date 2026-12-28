import React, { useState, useEffect, useMemo } from 'react';
import { 
  Milestone as MilestoneIcon, 
  Plus, 
  Check, 
  ArrowUp, 
  ArrowDown, 
  Trash2, 
  Calendar, 
  Sparkles,
  Target
} from 'lucide-react';
import { SpaceShell } from '../../../components/layout/SpaceShell';
import { ConfirmOverlay } from '../../../components/ui/ResponsiveOverlay';
import { GoalPlan, PlanMilestone } from '../../../types';
import { 
  getPlans, 
  getPlanMilestones, 
  saveMilestone, 
  deleteMilestone, 
  toggleMilestoneCompletion,
  calculatePlanProgress
} from '../../../db/goalPlanQueries';
import { MilestoneModal } from './MilestoneModal';

export const PlansGoalsView: React.FC = () => {
  const [plans, setPlans] = useState<GoalPlan[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('all');
  const [milestones, setMilestones] = useState<PlanMilestone[]>([]);
  const [planProgressMap, setPlanProgressMap] = useState<Record<string, number>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMilestone, setEditingMilestone] = useState<PlanMilestone | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const fetchedPlans = await getPlans();
      setPlans(fetchedPlans);

      const allMs: PlanMilestone[] = [];
      const progMap: Record<string, number> = {};

      for (const p of fetchedPlans) {
        const [msList, prog] = await Promise.all([
          getPlanMilestones(p.id),
          calculatePlanProgress(p.id),
        ]);
        allMs.push(...msList);
        progMap[p.id] = prog;
      }

      setMilestones(allMs);
      setPlanProgressMap(progMap);
    } catch (err) {
      console.error('Failed to load milestones:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const planMap = useMemo(() => {
    const map = new Map<string, GoalPlan>();
    for (const p of plans) {
      map.set(p.id, p);
    }
    return map;
  }, [plans]);

  const displayedMilestones = useMemo(() => {
    let list = milestones;
    if (selectedPlanId !== 'all') {
      list = list.filter((m) => m.planId === selectedPlanId);
    }
    return list.sort((a, b) => {
      if (a.planId !== b.planId) return a.planId.localeCompare(b.planId);
      return a.order - b.order;
    });
  }, [milestones, selectedPlanId]);

  const handleToggleCompletion = async (id: string) => {
    await toggleMilestoneCompletion(id);
    await loadData();
  };

  const handleMoveOrder = async (ms: PlanMilestone, direction: 'up' | 'down') => {
    const planMs = milestones.filter((m) => m.planId === ms.planId).sort((a, b) => a.order - b.order);
    const currIdx = planMs.findIndex((m) => m.id === ms.id);
    if (currIdx === -1) return;

    const targetIdx = direction === 'up' ? currIdx - 1 : currIdx + 1;
    if (targetIdx < 0 || targetIdx >= planMs.length) return;

    const otherMs = planMs[targetIdx];
    const oldOrder = ms.order;
    const newOrder = otherMs.order;

    await Promise.all([
      saveMilestone({ ...ms, order: newOrder }),
      saveMilestone({ ...otherMs, order: oldOrder }),
    ]);

    await loadData();
  };

  const handleDelete = (id: string) => {
    setDeleteTargetId(id);
  };

  const confirmDelete = async () => {
    if (!deleteTargetId) return;
    await deleteMilestone(deleteTargetId);
    setDeleteTargetId(null);
    await loadData();
  };

  return (
    <SpaceShell
      backTo="/spaces"
      icon={
        <div className="size-9 rounded-xl bg-space-soft text-space-text flex items-center justify-center">
          <Target className="size-5" strokeWidth={1.75} />
        </div>
      }
      title="خارطة الأهداف والمراحل"
      subtitle="المراحل التسلسلية الكبرى (Milestones) التي ترسم مسار تقدمك من البداية حتى الإنجاز"
      badge={
        <div className="px-3.5 py-1.5 rounded-xl bg-space-soft border border-space-border text-xs font-bold text-space-text flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>{milestones.filter((m) => m.isCompleted).length} من {milestones.length} مراحل مكتملة</span>
        </div>
      }
    >
      <div className="space-y-6 pb-20 text-right font-['Tajawal']">
        {/* Filter Controls */}
        <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-3xl p-5 sm:p-6 border border-border-default flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2 overflow-x-auto max-w-full pb-1 no-scrollbar text-xs">
            <span className="text-[11px] text-text-muted font-bold shrink-0">الخطة:</span>
            <button
              onClick={() => setSelectedPlanId('all')}
              className={`min-h-11 px-3.5 py-1.5 rounded-xl font-bold transition-all cursor-pointer shrink-0 border ${
                selectedPlanId === 'all'
                  ? 'bg-space-soft text-space-text border-space-border'
                  : 'bg-bg-subtle text-text-muted hover:text-text-primary border-transparent'
              }`}
            >
              جميع الخطط ({plans.length})
            </button>
            {plans.map((p) => (
              <button
                key={p.id}
                onClick={() => setSelectedPlanId(p.id)}
                className={`min-h-11 px-3.5 py-1.5 rounded-xl font-bold transition-all cursor-pointer shrink-0 truncate max-w-[160px] border ${
                  selectedPlanId === p.id
                    ? 'bg-space-soft text-space-text border-space-border'
                    : 'bg-bg-subtle text-text-muted hover:text-text-primary border-transparent'
                }`}
              >
                {p.title}
              </button>
            ))}
          </div>

          <button
            onClick={() => {
              setEditingMilestone(null);
              setIsModalOpen(true);
            }}
            className="min-h-11 px-5 py-2.5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] transition-all cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>مرحلة جديدة</span>
          </button>
        </div>

        {/* Milestones Roadmap List */}
        {isLoading ? (
          <div className="text-center py-12 text-text-muted text-xs">
            جاري تحميل خارطة المراحل...
          </div>
        ) : displayedMilestones.length === 0 ? (
          <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-3xl p-10 border border-border-default text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-space-soft border border-space-border flex items-center justify-center mx-auto text-xl text-space-text">
              <MilestoneIcon className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-text-primary">لا توجد مراحل مسجلة</h3>
            <p className="text-xs text-text-muted max-w-sm mx-auto">
              أضف مراحل رئيسية لخطتك لقياس التقدم التراكمي وتحديد ما يلزم إنجازه تالياً
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {displayedMilestones.map((ms) => {
              const parentPlan = planMap.get(ms.planId);
              const planProgress = planProgressMap[ms.planId] || 0;

              return (
                <div
                  key={ms.id}
                  className={`p-4 sm:p-5 rounded-2xl border shadow-[var(--shadow-card)] transition-all flex flex-wrap sm:flex-nowrap items-start justify-between gap-4 min-w-0 ${
                    ms.isCompleted
                      ? 'bg-success-soft/40 border-success-border text-text-muted opacity-85'
                      : 'bg-bg-surface border-border-default hover:border-space-border text-text-primary'
                  }`}
                >
                  <div className="flex items-start gap-3.5 flex-1 min-w-0">
                    {/* Completion Checkbox */}
                    <button
                      onClick={() => handleToggleCompletion(ms.id)}
                      className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 cursor-pointer transition-all ${
                        ms.isCompleted
                          ? 'bg-success-base border-success-base text-on-accent'
                          : 'border-border-strong hover:border-space-primary'
                      }`}
                    >
                      {ms.isCompleted && <Check className="w-4 h-4 stroke-[3]" />}
                    </button>

                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="w-5 h-5 rounded-md bg-bg-subtle border border-border-subtle text-space-text text-[10px] font-bold flex items-center justify-center shrink-0 font-mono">
                          {ms.order}
                        </span>

                        <span className={`text-xs font-bold leading-relaxed break-words ${ms.isCompleted ? 'line-through opacity-75' : ''}`}>
                          {ms.title}
                        </span>

                        {parentPlan && (
                          <span className="px-2 py-0.5 rounded-md bg-space-soft text-space-text border border-space-border text-[10px] font-bold flex items-center gap-1">
                            <Target className="w-3 h-3 shrink-0" />
                            <span>{parentPlan.title} ({planProgress}%)</span>
                          </span>
                        )}
                      </div>

                      {ms.targetDate && (
                        <div className="flex items-center gap-1 text-[10px] text-text-muted pt-0.5">
                          <Calendar className="w-3 h-3 text-space-text shrink-0" />
                          <span>الموعد المستهدف: {ms.targetDate}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Reorder and Action controls */}
                  <div className="flex items-center gap-1 shrink-0 pt-0.5 self-end sm:self-start">
                    <button
                      onClick={() => handleMoveOrder(ms, 'up')}
                      className="min-w-11 min-h-11 p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-subtle flex items-center justify-center transition-colors cursor-pointer"
                      title="تحريك لأعلى في الترتيب"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleMoveOrder(ms, 'down')}
                      className="min-w-11 min-h-11 p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-subtle flex items-center justify-center transition-colors cursor-pointer"
                      title="تحريك لأسفل في الترتيب"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(ms.id)}
                      className="min-w-11 min-h-11 p-2 rounded-xl text-text-muted hover:text-danger-text hover:bg-danger-soft flex items-center justify-center transition-colors cursor-pointer"
                      title="حذف المرحلة"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Modal */}
        <MilestoneModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onMilestoneSaved={loadData}
          plans={plans}
          initialMilestone={editingMilestone}
          defaultPlanId={selectedPlanId !== 'all' ? selectedPlanId : undefined}
        />

        <ConfirmOverlay
          open={Boolean(deleteTargetId)}
          tone="danger"
          title="حذف هذه المرحلة؟"
          description="سيتم حذف المرحلة نهائياً من خارطة الخطة."
          confirmLabel="حذف"
          cancelLabel="تراجع"
          onConfirm={() => void confirmDelete()}
          onCancel={() => setDeleteTargetId(null)}
        />
      </div>
    </SpaceShell>
  );
};
