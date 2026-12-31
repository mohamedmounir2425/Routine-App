import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck2,
  CalendarPlus,
  Check,
  CheckCircle2,
  GitBranch,
  Milestone,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  deleteMilestone,
  saveMilestone,
  toggleMilestoneCompletion,
} from '../../../db/goalPlanQueries';
import { saveTask, toggleTaskCompletion } from '../../../db/taskQueries';
import {
  addItemToDayPlan,
  buildTaskRefKey,
  isItemSelectedForDay,
  removeItemFromDayPlan,
} from '../../../db/dayPlanQueries';
import type { DayPlan, GoalPlan, LifeSpaceId, LifeTask, PlanMilestone } from '../../../types';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { DatePicker } from '../../../components/ui/date-picker';
import { FormSegmentedControl } from '../../../components/ui/form-primitives';
import { blurActiveElement } from '../../../hooks/useVisualViewport';
import { celebrateCalmly } from '../../../utils/celebrate';
import { cn } from '../../../lib/utils';
import { planCategoryToSpaceId } from '../planCategoryTheme';
import { TaskSchedulePopover } from './TaskSchedulePopover';
import { GOAL_TASK_SPACE_OPTIONS, SPACE_BADGE_MAP } from './planBoardUtils';

export interface MilestoneDetailDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plan: GoalPlan;
  milestone: PlanMilestone | null;
  siblingMilestones: PlanMilestone[];
  tasks: LifeTask[];
  dayPlan?: DayPlan;
  todayStr: string;
  readOnly?: boolean;
  onStartFocus: (ms: PlanMilestone) => void;
  onStartTaskFocus: (task: LifeTask) => void;
  onChanged: () => void;
}

export const MilestoneDetailDrawer: React.FC<MilestoneDetailDrawerProps> = ({
  open,
  onOpenChange,
  plan,
  milestone,
  siblingMilestones,
  tasks,
  dayPlan,
  todayStr,
  readOnly = false,
  onStartFocus,
  onStartTaskFocus,
  onChanged,
}) => {
  const [title, setTitle] = useState('');
  const [isCompleted, setIsCompleted] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [dependsOnIds, setDependsOnIds] = useState<string[]>([]);
  const [initialSnap, setInitialSnap] = useState('');

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskSpace, setNewTaskSpace] = useState<LifeSpaceId>(() =>
    planCategoryToSpaceId(plan.category)
  );
  const [addingTask, setAddingTask] = useState(false);
  const [saving, setSaving] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => {
    if (!open || !milestone) return;
    setDiscardOpen(false);
    setDeleteOpen(false);
    setNewTaskTitle('');
    setNewTaskSpace(planCategoryToSpaceId(plan.category));

    const t = milestone.title;
    const done = Boolean(milestone.isCompleted);
    const sd = milestone.startDate || '';
    const td = milestone.targetDate || '';
    const deps = Array.isArray(milestone.dependsOnMilestoneIds)
      ? [...milestone.dependsOnMilestoneIds]
      : [];

    setTitle(t);
    setIsCompleted(done);
    setStartDate(sd);
    setTargetDate(td);
    setDependsOnIds(deps);
    setInitialSnap(JSON.stringify({ t, done, sd, td, deps: [...deps].sort() }));
  }, [open, milestone, plan.category]);

  const currentSnap = useMemo(
    () =>
      JSON.stringify({
        t: title,
        done: isCompleted,
        sd: startDate,
        td: targetDate,
        deps: [...dependsOnIds].sort(),
      }),
    [title, isCompleted, startDate, targetDate, dependsOnIds]
  );

  const isDirty = !readOnly && Boolean(initialSnap) && currentSnap !== initialSnap;

  const childTasks = useMemo(() => {
    if (!milestone) return [] as LifeTask[];
    return tasks
      .filter((t) => t.milestoneId === milestone.id)
      .sort((a, b) => Number(a.isCompleted) - Number(b.isCompleted) || a.createdAt.localeCompare(b.createdAt));
  }, [tasks, milestone]);

  const depCandidates = useMemo(() => {
    if (!milestone) return [] as PlanMilestone[];
    return siblingMilestones.filter((m) => m.id !== milestone.id);
  }, [siblingMilestones, milestone]);

  const forceClose = () => {
    blurActiveElement();
    setDiscardOpen(false);
    setDeleteOpen(false);
    onOpenChange(false);
  };

  const requestClose = () => {
    if (isDirty) {
      blurActiveElement();
      setDiscardOpen(true);
      return;
    }
    forceClose();
  };

  const toggleDependency = (depId: string) => {
    if (readOnly) return;
    setDependsOnIds((prev) =>
      prev.includes(depId) ? prev.filter((id) => id !== depId) : [...prev, depId]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!milestone || readOnly) return;
    const clean = title.trim();
    if (!clean) return;

    setSaving(true);
    try {
      const statusChanged = isCompleted !== Boolean(milestone.isCompleted);
      await saveMilestone({
        ...milestone,
        title: clean,
        startDate: startDate || undefined,
        targetDate: targetDate || undefined,
        dependsOnMilestoneIds: dependsOnIds.length > 0 ? dependsOnIds : undefined,
        isCompleted: statusChanged ? milestone.isCompleted : isCompleted,
        completedAt: isCompleted ? milestone.completedAt || new Date().toISOString() : undefined,
      });

      if (statusChanged) {
        const toggled = await toggleMilestoneCompletion(milestone.id);
        if (toggled?.isCompleted) {
          celebrateCalmly('milestone');
        }
      }

      toast.success('تم حفظ تفاصيل المحطة');
      onChanged();
      forceClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!milestone) return;
    await deleteMilestone(milestone.id);
    toast.success('تم حذف المحطة مع الإبقاء على مهامها المرتبطة');
    onChanged();
    forceClose();
  };

  const handleAddChildTask = async () => {
    if (!milestone || readOnly || addingTask) return;
    const clean = newTaskTitle.trim();
    if (!clean) return;
    setAddingTask(true);
    try {
      await saveTask({
        id: `task_ms_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        spaceId: newTaskSpace,
        planId: plan.id,
        milestoneId: milestone.id,
        sourceType: 'plan',
        sourceId: plan.id,
        title: clean,
        priority: 'medium',
        status: 'TODO',
        dueDate: todayStr,
        isCompleted: false,
        createdAt: new Date().toISOString(),
      });
      setNewTaskTitle('');
      toast.success(`أُضيفت مهمة داخل «${milestone.title}»`);
      onChanged();
    } finally {
      setAddingTask(false);
    }
  };

  const handleToggleChildTask = async (task: LifeTask) => {
    if (readOnly) return;
    await toggleTaskCompletion(task.id, todayStr);
    onChanged();
  };

  const handleToggleTaskToday = async (task: LifeTask) => {
    const refKey = buildTaskRefKey(task.id);
    if (isItemSelectedForDay(dayPlan, refKey)) {
      await removeItemFromDayPlan(todayStr, refKey);
      toast('أُزيلت من صفحة اليوم');
    } else {
      await addItemToDayPlan(todayStr, { refKey, sourceType: 'task', taskId: task.id });
      toast.success(`أُضيفت «${task.title}» إلى صفحة اليوم`);
    }
    onChanged();
  };

  if (!milestone) return null;

  const doneCount = childTasks.filter((t) => t.isCompleted).length;

  return (
    <>
      <ResponsiveOverlay
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) requestClose();
        }}
        kind="form"
        title="تفاصيل المحطة"
        description={plan.title}
        desktopClassName="max-w-lg"
        icon={
          <div className="size-10 rounded-xl bg-space-soft text-space-text flex items-center justify-center shrink-0">
            <Milestone className="size-5" strokeWidth={1.85} />
          </div>
        }
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
            <div className="flex items-center gap-1.5">
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => setDeleteOpen(true)}
                  className="min-h-10 px-3 rounded-xl text-xs font-bold text-danger-text hover:bg-danger-soft inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="size-4" />
                  <span>حذف</span>
                </button>
              )}
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => {
                    forceClose();
                    onStartFocus(milestone);
                  }}
                  className="min-h-10 px-3 rounded-xl border border-border-default bg-bg-subtle hover:border-space-border text-text-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="size-3.5" />
                  <span>جلسة تركيز</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 ms-auto">
              <button
                type="button"
                onClick={requestClose}
                className="min-h-10 px-3.5 rounded-xl text-xs font-bold text-text-muted hover:text-text-primary hover:bg-bg-subtle cursor-pointer"
              >
                {readOnly ? 'إغلاق' : 'إلغاء'}
              </button>
              {!readOnly && (
                <button
                  type="submit"
                  form="milestone-detail-drawer-form"
                  disabled={saving}
                  className="min-h-10 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black cursor-pointer disabled:opacity-60"
                >
                  حفظ التعديلات
                </button>
              )}
            </div>
          </div>
        }
      >
        <form
          id="milestone-detail-drawer-form"
          onSubmit={(e) => void handleSave(e)}
          className="flex flex-col gap-5 [&>*]:shrink-0 font-['Tajawal']"
        >
          {/* Title */}
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">
              عنوان المحطة
            </label>
            <input
              type="text"
              required
              disabled={readOnly}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full min-h-11 px-3.5 rounded-xl bg-bg-subtle border border-border-default text-sm font-bold text-text-primary focus:outline-none focus:border-space-primary disabled:opacity-75"
            />
          </div>

          {/* Status */}
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">الحالة</label>
            <FormSegmentedControl
              columns={2}
              value={isCompleted ? 'done' : 'open'}
              onChange={(val) => {
                if (!readOnly) setIsCompleted(val === 'done');
              }}
              options={[
                { value: 'open', label: 'قيد التنفيذ' },
                {
                  value: 'done',
                  label: 'مكتملة',
                  icon: <CheckCircle2 />,
                  activeClass: 'border-success-border bg-success-soft text-success-text',
                },
              ]}
            />
          </div>

          {/* Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-text-secondary">تاريخ البداية</label>
              <DatePicker
                value={startDate || null}
                onChange={(iso) => {
                  if (!readOnly) setStartDate(iso || '');
                }}
                presetContext="schedule"
                placeholder="اختياري…"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-text-secondary">الموعد المستهدف</label>
              <DatePicker
                value={targetDate || null}
                onChange={(iso) => {
                  if (!readOnly) setTargetDate(iso || '');
                }}
                presetContext="schedule"
                placeholder="اختياري…"
              />
            </div>
          </div>

          {/* Dependencies */}
          {depCandidates.length > 0 && (
            <div className="space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-bold text-text-secondary">
                <GitBranch className="size-3.5" />
                <span>تعتمد على محطة</span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {depCandidates.map((dep) => {
                  const active = dependsOnIds.includes(dep.id);
                  return (
                    <button
                      key={dep.id}
                      type="button"
                      disabled={readOnly}
                      onClick={() => toggleDependency(dep.id)}
                      className={cn(
                        'min-h-8.5 px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors max-w-full',
                        active
                          ? 'border-space-border bg-space-soft text-space-text'
                          : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary'
                      )}
                    >
                      {active && <Check className="size-3 shrink-0" />}
                      <span className="truncate">{dep.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Child Tasks Section */}
          <div className="space-y-2.5 border-t border-border-subtle pt-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black text-text-primary">
                المهام داخل هذه المحطة{' '}
                <span className="font-mono tabular-nums text-text-muted font-bold">
                  ({doneCount}/{childTasks.length})
                </span>
              </span>
            </div>

            {childTasks.length === 0 ? (
              <p className="text-xs text-text-muted m-0">
                لا توجد مهام داخل هذه المحطة بعد — أضف أول مهمة بالأسفل.
              </p>
            ) : (
              <div className="space-y-1.5">
                {childTasks.map((task) => {
                  const inToday = isItemSelectedForDay(dayPlan, buildTaskRefKey(task.id));
                  const spaceMeta = SPACE_BADGE_MAP[task.spaceId] ?? SPACE_BADGE_MAP.plans;
                  return (
                    <div
                      key={task.id}
                      className="rounded-xl border border-border-default bg-bg-subtle/50 px-3 py-2 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={readOnly}
                          onClick={() => void handleToggleChildTask(task)}
                          aria-label={task.isCompleted ? 'إعادة فتح المهمة' : 'إتمام المهمة'}
                          className="grid size-7 place-items-center shrink-0 cursor-pointer"
                        >
                          <span
                            className={cn(
                              'size-5 rounded-full border-2 flex items-center justify-center transition-colors',
                              task.isCompleted
                                ? 'bg-success-base border-success-base text-white'
                                : 'border-border-strong hover:border-space-primary'
                            )}
                          >
                            {task.isCompleted && <Check className="size-3 stroke-[3]" />}
                          </span>
                        </button>
                        <span
                          className={cn(
                            'text-xs font-bold flex-1 min-w-0 truncate',
                            task.isCompleted ? 'line-through text-text-muted' : 'text-text-primary'
                          )}
                        >
                          {task.title}
                        </span>
                        <span className={cn('px-1.5 py-0.5 rounded-md border text-[10px] font-bold shrink-0', spaceMeta.badgeClass)}>
                          {spaceMeta.label}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-1.5 ps-9">
                        <div className="flex items-center gap-1.5">
                          <TaskSchedulePopover
                            task={task}
                            todayStr={todayStr}
                            disabled={readOnly}
                            onSaved={onChanged}
                          />
                          {!task.isCompleted && !readOnly && (
                            <button
                              type="button"
                              onClick={() => void handleToggleTaskToday(task)}
                              className={cn(
                                'min-h-8 px-2 rounded-lg border text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors',
                                inToday
                                  ? 'bg-success-soft border-success-border text-success-text'
                                  : 'bg-bg-surface border-border-default text-text-secondary hover:text-text-primary'
                              )}
                            >
                              {inToday ? (
                                <CalendarCheck2 className="size-3" />
                              ) : (
                                <CalendarPlus className="size-3" />
                              )}
                              <span>{inToday ? 'في يومي' : 'أضف ليومي'}</span>
                            </button>
                          )}
                        </div>

                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() => {
                              forceClose();
                              onStartTaskFocus(task);
                            }}
                            className="min-h-8 px-2 rounded-lg text-[10.5px] font-bold text-space-text hover:bg-space-soft inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Play className="size-3" />
                            <span>جلسة</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Quick-Add Child Task (uses div+button to avoid nested form) */}
            {!readOnly && (
              <div className="rounded-xl border border-dashed border-border-strong bg-bg-subtle/40 p-2.5 space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleAddChildTask();
                      }
                    }}
                    placeholder="أضف مهمة جديدة داخل المحطة…"
                    className="flex-1 min-w-0 min-h-9 px-3 rounded-lg bg-bg-surface border border-border-default text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-space-primary"
                  />
                  <button
                    type="button"
                    disabled={addingTask || !newTaskTitle.trim()}
                    onClick={() => void handleAddChildTask()}
                    className="min-h-9 px-3 rounded-lg bg-space-primary text-space-primary-fg text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="size-3.5" />
                    <span>إضافة</span>
                  </button>
                </div>
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                  {GOAL_TASK_SPACE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setNewTaskSpace(opt.id)}
                      className={cn(
                        'shrink-0 min-h-7 px-2 rounded-md border text-[10px] font-bold cursor-pointer transition-colors',
                        newTaskSpace === opt.id
                          ? opt.badgeClass
                          : 'bg-bg-surface border-transparent text-text-muted hover:text-text-primary'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </form>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={discardOpen}
        tone="warning"
        title="تجاهل التعديلات غير المحفوظة؟"
        description="لديك تغييرات لم تُحفظ بعد في تفاصيل المحطة."
        confirmLabel="تجاهل"
        cancelLabel="متابعة التعديل"
        onConfirm={forceClose}
        onCancel={() => setDiscardOpen(false)}
      />

      <ConfirmOverlay
        open={deleteOpen}
        tone="danger"
        title={`حذف محطة «${milestone.title}»؟`}
        description="سيتم حذف المحطة مع الإبقاء على مهامها المرتبطة (تُفك فقط من المحطة)."
        confirmLabel="حذف"
        cancelLabel="تراجع"
        onConfirm={() => void handleDeleteConfirmed()}
        onCancel={() => setDeleteOpen(false)}
      />
    </>
  );
};
