import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Calendar, ChevronDown, Sparkles } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { LifeTask, TaskPriority, LifeSpaceId, GoalPlan, PlanMilestone } from '../../../types';
import { saveTask } from '../../../db/taskQueries';
import { getPlanMilestones } from '../../../db/goalPlanQueries';

interface PlanTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTaskSaved: () => void;
  plan: GoalPlan;
  defaultMilestoneId?: string;
}

const SPACE_OPTIONS: Array<{ key: LifeSpaceId; label: string; icon: string }> = [
  { key: 'work', label: 'العمل والإنتاجية (Work)', icon: '💼' },
  { key: 'health', label: 'الصحة والتمارين (Health)', icon: '🏋️' },
  { key: 'worship', label: 'العبادات والروحانيات (Worship)', icon: '🕌' },
  { key: 'home', label: 'المنزل والأسرة (Home)', icon: '🏠' },
];

export const PlanTaskModal: React.FC<PlanTaskModalProps> = ({
  isOpen,
  onClose,
  onTaskSaved,
  plan,
  defaultMilestoneId,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [spaceId, setSpaceId] = useState<LifeSpaceId>(
    plan.category === 'health' ? 'health' : plan.category === 'faith' ? 'worship' : 'work'
  );
  const [milestoneId, setMilestoneId] = useState<string>(defaultMilestoneId || '');
  const [priority, setPriority] = useState<TaskPriority>('high');
  const [dueDate, setDueDate] = useState('');
  const [milestones, setMilestones] = useState<PlanMilestone[]>([]);
  const [showExtra, setShowExtra] = useState(false);

  useEffect(() => {
    if (isOpen && plan) {
      setShowExtra(false);
      getPlanMilestones(plan.id).then((list) => {
        setMilestones(list);
        if (defaultMilestoneId) {
          setMilestoneId(defaultMilestoneId);
        } else if (list.length > 0) {
          const firstIncomplete = list.find((m) => !m.isCompleted);
          setMilestoneId(firstIncomplete ? firstIncomplete.id : list[0].id);
        }
      });
      setTitle('');
      setDescription('');
      setPriority('high');
      setDueDate(new Date().toISOString().split('T')[0]);
    }
  }, [isOpen, plan, defaultMilestoneId]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const taskToSave: LifeTask = {
      id: `task_plan_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      spaceId, // Preserves the originating primary Space!
      planId: plan.id,
      milestoneId: milestoneId || undefined,
      sourceType: 'plan',
      title: title.trim(),
      description: description.trim() || undefined,
      priority,
      dueDate: dueDate || undefined,
      isCompleted: false,
      createdAt: new Date().toISOString(),
    };

    await saveTask(taskToSave);
    onTaskSaved();
    onClose();
  };

  const optionalFilledCount = [milestoneId, description.trim()].filter(Boolean).length;

  return createPortal(
    <div
      className="fixed inset-0 z-[var(--z-overlay)] flex items-end md:items-center justify-center p-0 md:p-4 bg-[var(--bg-overlay)] backdrop-blur-sm animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="relative z-[var(--z-modal)] w-full max-w-lg bg-bg-surface-elevated rounded-t-3xl rounded-b-none md:rounded-3xl border border-border-default shadow-[var(--shadow-elevated)] text-right font-['Tajawal'] max-h-[90dvh] md:max-h-[calc(100dvh-2rem)] flex flex-col overflow-hidden"
        dir="rtl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 p-4 sm:p-5 border-b border-border-default bg-bg-surface shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-5 h-5 text-space-text shrink-0" />
            <h2 className="text-base sm:text-lg font-black text-text-primary truncate">
              إضافة مهمة تنفيذية ({plan.title})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-11 min-h-11 p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-subtle flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form id="plan-task-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* Title */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-text-secondary mb-1.5">
              <span>عنوان المهمة التنفيذية</span>
              <span className="font-bold text-danger-base" aria-hidden="true">*</span>
              <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger-text">مطلوب</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: دراسة درس Interfaces وحل التمارين..."
              required
              className="w-full min-h-11 px-4 py-2.5 rounded-xl bg-bg-subtle border border-border-default text-text-primary placeholder:text-text-muted text-sm focus:outline-none focus:border-space-primary"
            />
          </div>

          {/* Primary Space selector (Compact 2-Column) */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-text-secondary mb-1.5">
              <span>مساحة الحياة (Space)</span>
              <span className="font-bold text-danger-base" aria-hidden="true">*</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              {SPACE_OPTIONS.map((sp) => (
                <button
                  key={sp.key}
                  type="button"
                  onClick={() => setSpaceId(sp.key)}
                  className={cn(
                    'min-h-11 py-2 px-3 rounded-xl text-xs font-bold border flex items-center gap-2 transition-all cursor-pointer',
                    spaceId === sp.key
                      ? 'bg-space-soft border-space-border text-space-text shadow-2xs'
                      : 'bg-bg-subtle border-border-default text-text-muted hover:text-text-primary'
                  )}
                >
                  <span className="shrink-0">{sp.icon}</span>
                  <span className="truncate">{sp.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Compact 2-Column Priority & Due Date */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-text-secondary mb-1.5">
                الأولوية
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full min-h-11 px-3 py-2 rounded-xl bg-bg-subtle border border-border-default text-text-primary text-xs focus:outline-none focus:border-space-primary cursor-pointer"
              >
                <option value="high">عالية</option>
                <option value="medium">متوسطة</option>
                <option value="low">مرنة</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-text-secondary mb-1.5 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-space-text" />
                <span>تاريخ التنفيذ</span>
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full min-h-11 px-3 py-2 rounded-xl bg-bg-subtle border border-border-default text-text-primary text-xs focus:outline-none focus:border-space-primary"
              />
            </div>
          </div>

          {/* Collapsible Optional Details */}
          <div className="overflow-hidden rounded-2xl border border-border-default bg-bg-subtle/50">
            <button
              type="button"
              onClick={() => setShowExtra(v => !v)}
              aria-expanded={showExtra}
              className="flex min-h-11 w-full items-center justify-between gap-2 px-4 py-2.5 text-start text-xs font-bold text-text-primary transition-colors hover:bg-bg-subtle cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <span>تفاصيل إضافية (اختياري)</span>
                {optionalFilledCount > 0 && (
                  <span className="rounded-full bg-space-soft px-2 py-0.5 text-[10px] font-bold text-space-text tabular-nums">
                    {optionalFilledCount}
                  </span>
                )}
              </span>
              <ChevronDown
                className={cn(
                  'size-4 text-text-muted transition-transform duration-200',
                  showExtra && 'rotate-180'
                )}
              />
            </button>

            {showExtra && (
              <div className="space-y-3.5 border-t border-border-default p-4">
                {/* Milestone selector */}
                {milestones.length > 0 && (
                  <div>
                    <label className="block text-xs font-bold text-text-secondary mb-1.5">
                      المرحلة المستهدفة (Milestone)
                    </label>
                    <select
                      value={milestoneId}
                      onChange={(e) => setMilestoneId(e.target.value)}
                      className="w-full min-h-11 px-3 py-2 rounded-xl bg-bg-surface border border-border-default text-text-primary text-xs focus:outline-none focus:border-space-primary cursor-pointer"
                    >
                      <option value="">-- بدون مرحلة محددة --</option>
                      {milestones.map((m) => (
                        <option key={m.id} value={m.id}>
                          المرحلة {m.order}: {m.title}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Description */}
                <div>
                  <label className="block text-xs font-bold text-text-secondary mb-1.5">
                    تفاصيل إضافية
                  </label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="روابط المراجع أو تفاصيل التنفيذ..."
                    rows={2}
                    className="w-full px-4 py-2.5 rounded-xl bg-bg-surface border border-border-default text-text-primary placeholder:text-text-muted text-xs focus:outline-none focus:border-space-primary resize-none"
                  />
                </div>
              </div>
            )}
          </div>
        </form>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2.5 p-4 sm:p-5 border-t border-border-default bg-bg-surface shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 px-4 py-2 rounded-xl text-xs font-bold text-text-muted hover:text-text-primary hover:bg-bg-subtle transition-colors cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="submit"
            form="plan-task-form"
            className="min-h-11 px-5 py-2.5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black shadow-lg active:scale-[0.98] transition-all cursor-pointer"
          >
            إضافة المهمة
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
