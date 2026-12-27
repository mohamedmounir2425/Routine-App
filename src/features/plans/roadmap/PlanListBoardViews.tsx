import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle, Circle, GraduationCap, Lock, Sparkle } from '@phosphor-icons/react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  deleteMilestone,
  saveMilestone,
  toggleMilestoneCompletion,
} from '../../../db/goalPlanQueries';
import { saveTask, toggleTaskCompletion } from '../../../db/taskQueries';
import type { GoalPlan, LearningItem, LifeTask, PlanMilestone } from '../../../types';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { FormSelectPicker } from '../../../components/ui/form-primitives';
import { blurActiveElement } from '../../../hooks/useVisualViewport';
import { getLocalDateString } from '../../../utils/dateUtils';
import { cn } from '../../../lib/utils';
import { planCategoryToSpaceId } from '../planCategoryTheme';

export interface PlanDetailPanelProps {
  plan: GoalPlan;
  milestones: PlanMilestone[];
  tasks: LifeTask[];
  courses: LearningItem[];
  activeMilestoneIndex: number;
  readOnly: boolean;
  onOpenProofMilestone: (ms: PlanMilestone) => void;
  onOpenProofTask: (task: LifeTask) => void;
  onOpenProofCourse: (course: LearningItem) => void;
  onChanged: () => void;
}

type BoardColumnKey = 'todo' | 'in_progress' | 'done';

interface BoardEntry {
  id: string;
  kind: 'milestone' | 'task';
  title: string;
  metaPrefix?: string;
  metaValue?: string;
  column: BoardColumnKey;
  milestone?: PlanMilestone;
  task?: LifeTask;
}

function getColumnForMilestone(
  ms: PlanMilestone,
  idx: number,
  activeIdx: number
): BoardColumnKey {
  if (ms.isCompleted) return 'done';
  if (idx === activeIdx) return 'in_progress';
  return 'todo';
}

function getColumnForTask(task: LifeTask): BoardColumnKey {
  if (task.isCompleted || task.status === 'DONE') return 'done';
  if (task.status === 'IN_PROGRESS') return 'in_progress';
  return 'todo';
}

export const PlanListViewPanel: React.FC<PlanDetailPanelProps> = ({
  plan,
  milestones,
  tasks,
  courses,
  activeMilestoneIndex,
  readOnly,
  onOpenProofMilestone,
  onOpenProofTask,
  onOpenProofCourse,
  onChanged,
}) => {
  const [quickMsTitle, setQuickMsTitle] = useState('');
  const [addingMs, setAddingMs] = useState(false);

  const [editingMsId, setEditingMsId] = useState<string | null>(null);
  const [editingMsTitle, setEditingMsTitle] = useState('');
  const [deleteMsTarget, setDeleteMsTarget] = useState<PlanMilestone | null>(null);

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [draftTaskTitle, setDraftTaskTitle] = useState('');
  const [draftTaskMsId, setDraftTaskMsId] = useState('');
  const [discardTaskOpen, setDiscardTaskOpen] = useState(false);

  const milestoneOptions = useMemo(
    () => milestones.map((m, idx) => ({ value: m.id, label: `${idx + 1}. ${m.title}` })),
    [milestones]
  );

  const handleQuickAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || addingMs) return;
    const clean = quickMsTitle.trim();
    if (!clean) return;
    setAddingMs(true);
    try {
      const nextOrder =
        milestones.reduce((max, m) => Math.max(max, m.order || 0), 0) + 1;
      await saveMilestone({
        planId: plan.id,
        title: clean,
        order: nextOrder,
        isCompleted: false,
      });
      setQuickMsTitle('');
      toast.success(`تمت إضافة المحطة «${clean}»`);
      onChanged();
    } finally {
      setAddingMs(false);
    }
  };

  const handleSaveInlineEdit = async (ms: PlanMilestone) => {
    const clean = editingMsTitle.trim();
    if (!clean) {
      setEditingMsId(null);
      setEditingMsTitle('');
      return;
    }
    if (clean !== ms.title) {
      await saveMilestone({ ...ms, title: clean });
      toast.success('تم تحديث عنوان المحطة');
      onChanged();
    }
    setEditingMsId(null);
    setEditingMsTitle('');
  };

  const handleDeleteMilestoneConfirmed = async () => {
    if (!deleteMsTarget) return;
    await deleteMilestone(deleteMsTarget.id);
    toast.success('تم حذف المحطة');
    setDeleteMsTarget(null);
    onChanged();
  };

  const handleToggleMilestone = async (ms: PlanMilestone) => {
    if (readOnly) return;
    await toggleMilestoneCompletion(ms.id);
    onChanged();
  };

  const handleToggleTask = async (task: LifeTask) => {
    if (readOnly) return;
    await toggleTaskCompletion(task.id);
    onChanged();
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const clean = draftTaskTitle.trim();
    if (!clean) return;
    const newTask: LifeTask = {
      id: `task_plan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      spaceId: planCategoryToSpaceId(plan.category),
      title: clean,
      dueDate: getLocalDateString(),
      priority: 'medium',
      status: 'TODO',
      isCompleted: false,
      sourceType: 'plan',
      sourceId: plan.id,
      planId: plan.id,
      milestoneId: draftTaskMsId || undefined,
      createdAt: new Date().toISOString(),
    };
    await saveTask(newTask);
    toast.success(`تمت إضافة المهمة «${clean}»`);
    blurActiveElement();
    setDraftTaskTitle('');
    setDraftTaskMsId('');
    setDiscardTaskOpen(false);
    setTaskModalOpen(false);
    onChanged();
  };

  return (
    <div className="space-y-6 font-['Tajawal'] tracking-normal">
      {/* Milestones Hairline List */}
      <section className="rounded-2xl border border-border-default bg-bg-surface overflow-hidden shadow-[var(--shadow-card)]">
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-border-subtle">
          <h2 className="text-sm font-black text-text-primary m-0">
            المراحل والمحطات{' '}
            <span className="font-mono tabular-nums text-xs font-bold text-text-muted">
              ({milestones.filter((m) => m.isCompleted).length}/{milestones.length})
            </span>
          </h2>
          {!readOnly && (
            <span className="hidden md:inline text-[11px] text-text-muted">
              اضغط Enter لإضافة أو حفظ المحطة
            </span>
          )}
        </div>

        {milestones.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-text-muted">
            لا توجد محطات بعد — أضف أول محطة من السطر بالأسفل.
          </div>
        ) : (
          <ul className="divide-y divide-border-subtle m-0 p-0 list-none">
            {milestones.map((ms, idx) => {
              const isActive = !ms.isCompleted && idx === activeMilestoneIndex;
              const isEditing = editingMsId === ms.id;
              return (
                <li
                  key={ms.id}
                  className={cn(
                    'flex items-center justify-between gap-2.5 px-4 py-2.5 transition-colors',
                    isActive ? 'bg-space-soft/40' : 'hover:bg-bg-subtle/50'
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <button
                      type="button"
                      disabled={readOnly}
                      aria-label={ms.isCompleted ? `إلغاء إتمام ${ms.title}` : `إتمام ${ms.title}`}
                      onClick={() => void handleToggleMilestone(ms)}
                      className={cn(
                        'size-9 rounded-xl flex items-center justify-center shrink-0 transition-colors',
                        readOnly ? 'cursor-default' : 'cursor-pointer hover:bg-bg-subtle'
                      )}
                    >
                      {ms.isCompleted ? (
                        <CheckCircle className="size-5 text-success-text" weight="duotone" />
                      ) : isActive ? (
                        <Sparkle className="size-5 text-space-text" weight="duotone" />
                      ) : (
                        <Circle className="size-5 text-text-muted" weight="regular" />
                      )}
                    </button>

                    <span className="font-mono tabular-nums text-[11px] font-bold text-text-muted w-5 shrink-0">
                      {idx + 1}
                    </span>

                    {isEditing && !readOnly ? (
                      <div className="flex items-center gap-1.5 flex-1 min-w-0">
                        <input
                          type="text"
                          autoFocus
                          value={editingMsTitle}
                          onChange={(e) => setEditingMsTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleSaveInlineEdit(ms);
                            } else if (e.key === 'Escape') {
                              setEditingMsId(null);
                              setEditingMsTitle('');
                            }
                          }}
                          className="flex-1 min-w-0 min-h-9 px-3 rounded-lg bg-bg-surface border border-space-primary text-xs sm:text-sm text-text-primary focus:outline-none"
                        />
                        <button
                          type="button"
                          aria-label="حفظ"
                          onClick={() => void handleSaveInlineEdit(ms)}
                          className="size-9 rounded-lg bg-space-primary text-space-primary-fg flex items-center justify-center cursor-pointer shrink-0"
                        >
                          <Check className="size-4" strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          aria-label="إلغاء"
                          onClick={() => {
                            setEditingMsId(null);
                            setEditingMsTitle('');
                          }}
                          className="size-9 rounded-lg text-text-muted hover:text-text-primary flex items-center justify-center cursor-pointer shrink-0"
                        >
                          <X className="size-4" strokeWidth={1.75} />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (!readOnly) onOpenProofMilestone(ms);
                        }}
                        className={cn(
                          'min-w-0 flex-1 text-right bg-transparent border-0 p-0 flex items-center gap-2',
                          readOnly ? 'cursor-default' : 'cursor-pointer'
                        )}
                      >
                        <span
                          className={cn(
                            'text-xs sm:text-sm font-bold truncate',
                            ms.isCompleted ? 'line-through text-text-muted' : 'text-text-primary'
                          )}
                        >
                          {ms.title}
                        </span>
                        {isActive && (
                          <span className="hidden sm:inline-flex items-center rounded-md bg-space-primary px-1.5 py-0.5 text-[10px] font-bold text-space-primary-fg shrink-0">
                            الحالية
                          </span>
                        )}
                      </button>
                    )}
                  </div>

                  {!readOnly && !isEditing && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenProofMilestone(ms)}
                        className="min-h-8 px-2.5 rounded-lg text-[11px] font-bold text-space-text hover:bg-space-soft transition-colors cursor-pointer"
                      >
                        إثبات
                      </button>
                      <button
                        type="button"
                        aria-label={`تعديل ${ms.title}`}
                        onClick={() => {
                          setEditingMsId(ms.id);
                          setEditingMsTitle(ms.title);
                        }}
                        className="size-8 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-subtle flex items-center justify-center cursor-pointer"
                      >
                        <Pencil className="size-3.5" strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        aria-label={`حذف ${ms.title}`}
                        onClick={() => setDeleteMsTarget(ms)}
                        className="size-8 rounded-lg text-text-muted hover:text-danger-text hover:bg-danger-soft flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="size-3.5" strokeWidth={1.75} />
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {!readOnly && (
          <form
            onSubmit={(e) => void handleQuickAddMilestone(e)}
            className="flex items-center gap-2 border-t border-border-subtle px-4 py-2.5 bg-bg-subtle/40"
          >
            <Plus className="size-4 text-text-muted shrink-0" strokeWidth={1.75} />
            <input
              type="text"
              value={quickMsTitle}
              onChange={(e) => setQuickMsTitle(e.target.value)}
              placeholder="أضف محطة جديدة واضغط Enter…"
              className="flex-1 min-w-0 min-h-9 bg-transparent text-xs sm:text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
            />
            {quickMsTitle.trim() && (
              <button
                type="submit"
                disabled={addingMs}
                className="min-h-9 px-3 rounded-lg bg-space-primary text-space-primary-fg text-xs font-bold cursor-pointer shrink-0 disabled:opacity-50"
              >
                إضافة
              </button>
            )}
          </form>
        )}
      </section>

      {/* Linked Tasks Section */}
      <section className="rounded-2xl border border-border-default bg-bg-surface overflow-hidden shadow-[var(--shadow-card)]">
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-border-subtle">
          <h2 className="text-sm font-black text-text-primary m-0">
            المهام المرتبطة{' '}
            <span className="font-mono tabular-nums text-xs font-bold text-text-muted">
              ({tasks.filter((t) => t.isCompleted).length}/{tasks.length})
            </span>
          </h2>
          {!readOnly && (
            <button
              type="button"
              onClick={() => setTaskModalOpen(true)}
              className="min-h-9 px-3 rounded-xl bg-bg-subtle hover:bg-space-soft hover:text-space-text text-text-primary text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Plus className="size-3.5" strokeWidth={1.75} />
              <span>مهمة جديدة</span>
            </button>
          )}
        </div>

        {tasks.length === 0 ? (
          <div className="px-4 py-5 text-center text-xs text-text-muted">
            لا توجد مهام مرتبطة بهذه الخطة حالياً.
          </div>
        ) : (
          <ul className="divide-y divide-border-subtle m-0 p-0 list-none">
            {tasks.map((task) => {
              const linkedMs = task.milestoneId
                ? milestones.find((m) => m.id === task.milestoneId)
                : undefined;
              return (
                <li
                  key={task.id}
                  className="flex items-center justify-between gap-2.5 px-4 py-2.5 hover:bg-bg-subtle/50 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <button
                      type="button"
                      disabled={readOnly}
                      aria-label={task.isCompleted ? `إعادة فتح ${task.title}` : `إتمام ${task.title}`}
                      onClick={() => void handleToggleTask(task)}
                      className={cn(
                        'size-9 rounded-xl flex items-center justify-center shrink-0',
                        readOnly ? 'cursor-default' : 'cursor-pointer hover:bg-bg-subtle'
                      )}
                    >
                      {task.isCompleted ? (
                        <CheckCircle className="size-5 text-success-text" weight="duotone" />
                      ) : (
                        <Circle className="size-5 text-text-muted" weight="regular" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!readOnly) onOpenProofTask(task);
                      }}
                      className={cn(
                        'min-w-0 flex-1 text-right bg-transparent border-0 p-0',
                        readOnly ? 'cursor-default' : 'cursor-pointer'
                      )}
                    >
                      <span
                        className={cn(
                          'block text-xs sm:text-sm font-bold truncate',
                          task.isCompleted ? 'line-through text-text-muted' : 'text-text-primary'
                        )}
                      >
                        {task.title}
                      </span>
                      {(linkedMs || task.actualMinutes) && (
                        <span className="block text-[11px] text-text-muted truncate">
                          {linkedMs?.title}
                          {linkedMs && task.actualMinutes ? ' · ' : ''}
                          {task.actualMinutes ? (
                            <span className="font-mono tabular-nums">{task.actualMinutes} د</span>
                          ) : null}
                        </span>
                      )}
                    </button>
                  </div>

                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => onOpenProofTask(task)}
                      className="min-h-8 px-2.5 rounded-lg text-[11px] font-bold text-space-text hover:bg-space-soft transition-colors cursor-pointer shrink-0"
                    >
                      جلسة
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Linked Courses Section (compact) */}
      {courses.length > 0 && (
        <section className="rounded-2xl border border-border-default bg-bg-surface overflow-hidden shadow-[var(--shadow-card)]">
          <div className="px-4 py-3 border-b border-border-subtle">
            <h2 className="text-sm font-black text-text-primary m-0">
              الدورات المرتبطة{' '}
              <span className="font-mono tabular-nums text-xs font-bold text-text-muted">
                ({courses.length})
              </span>
            </h2>
          </div>
          <ul className="divide-y divide-border-subtle m-0 p-0 list-none">
            {courses.map((course) => (
              <li key={course.id}>
                <button
                  type="button"
                  onClick={() => {
                    if (!readOnly) onOpenProofCourse(course);
                  }}
                  className={cn(
                    'w-full flex items-center justify-between gap-3 px-4 py-3 text-right transition-colors',
                    readOnly ? 'cursor-default' : 'cursor-pointer hover:bg-bg-subtle/60'
                  )}
                >
                  <span className="inline-flex items-center gap-2.5 min-w-0">
                    <GraduationCap className="size-4.5 text-info-text shrink-0" weight="duotone" />
                    <span className="text-xs sm:text-sm font-bold text-text-primary truncate">
                      {course.title}
                    </span>
                  </span>
                  <span className="font-mono tabular-nums text-xs font-bold text-text-muted shrink-0">
                    {course.completedUnits}/{course.totalUnits}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Add Linked Task Overlay */}
      <ResponsiveOverlay
        open={taskModalOpen}
        onOpenChange={(next) => {
          if (!next) {
            if (draftTaskTitle.trim()) setDiscardTaskOpen(true);
            else {
              blurActiveElement();
              setTaskModalOpen(false);
            }
          }
        }}
        kind="form"
        title="مهمة مرتبطة بالخطة"
        description={plan.title}
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <button
              type="button"
              onClick={() => {
                if (draftTaskTitle.trim()) setDiscardTaskOpen(true);
                else {
                  blurActiveElement();
                  setTaskModalOpen(false);
                }
              }}
              className="min-h-11 px-4 rounded-xl text-xs font-bold text-text-muted hover:text-text-primary cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              form="plan-quick-task-form"
              className="min-h-11 px-5 rounded-xl bg-space-primary text-space-primary-fg text-xs font-black cursor-pointer"
            >
              إضافة المهمة
            </button>
          </div>
        }
      >
        <form
          id="plan-quick-task-form"
          onSubmit={(e) => void handleCreateTask(e)}
          className="flex flex-col gap-4 [&>*]:shrink-0 text-right font-['Tajawal']"
        >
          <div className="space-y-1.5">
            <label htmlFor="plan-task-title" className="block text-xs font-bold text-text-secondary">
              عنوان المهمة
            </label>
            <input
              id="plan-task-title"
              type="text"
              autoFocus
              required
              value={draftTaskTitle}
              onChange={(e) => setDraftTaskTitle(e.target.value)}
              placeholder="مثال: مراجعة الفصل الأول..."
              className="w-full min-h-11 px-4 rounded-xl bg-bg-subtle border border-border-default text-text-primary placeholder:text-text-muted text-sm focus:outline-none focus:border-space-primary"
            />
          </div>

          {milestoneOptions.length > 0 && (
            <div className="space-y-1.5">
              <span className="block text-xs font-bold text-text-secondary">ربط بمحطة (اختياري)</span>
              <FormSelectPicker
                value={draftTaskMsId}
                onChange={setDraftTaskMsId}
                options={milestoneOptions}
                emptyLabel="بدون محطة محددة"
                title="اختر المحطة"
              />
            </div>
          )}
        </form>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={discardTaskOpen}
        tone="warning"
        title="تجاهل المهمة الجديدة؟"
        description="لديك عنوان لم يتم حفظه بعد."
        confirmLabel="تجاهل"
        cancelLabel="متابعة"
        onConfirm={() => {
          blurActiveElement();
          setDraftTaskTitle('');
          setDraftTaskMsId('');
          setDiscardTaskOpen(false);
          setTaskModalOpen(false);
        }}
        onCancel={() => setDiscardTaskOpen(false)}
      />

      <ConfirmOverlay
        open={Boolean(deleteMsTarget)}
        tone="danger"
        title={`حذف محطة «${deleteMsTarget?.title ?? ''}»؟`}
        description="لا يمكن التراجع بعد الحذف."
        confirmLabel="حذف"
        cancelLabel="تراجع"
        onConfirm={() => void handleDeleteMilestoneConfirmed()}
        onCancel={() => setDeleteMsTarget(null)}
      />
    </div>
  );
};

const BOARD_COLUMNS: Array<{
  key: BoardColumnKey;
  label: string;
  accentDot: string;
}> = [
  { key: 'todo', label: 'القادمة', accentDot: 'bg-border-strong' },
  { key: 'in_progress', label: 'قيد التنفيذ', accentDot: 'bg-space-primary' },
  { key: 'done', label: 'مكتملة', accentDot: 'bg-success-base' },
];

export const PlanBoardViewPanel: React.FC<PlanDetailPanelProps> = ({
  milestones,
  tasks,
  activeMilestoneIndex,
  readOnly,
  onOpenProofMilestone,
  onOpenProofTask,
  onChanged,
}) => {
  const [mobileFilter, setMobileFilter] = useState<'all' | BoardColumnKey>('all');

  const entries = useMemo<BoardEntry[]>(() => {
    const msEntries: BoardEntry[] = milestones.map((ms, idx) => ({
      id: `ms_${ms.id}`,
      kind: 'milestone',
      title: ms.title,
      metaPrefix: 'محطة',
      metaValue: String(idx + 1),
      column: getColumnForMilestone(ms, idx, activeMilestoneIndex),
      milestone: ms,
    }));
    const taskEntries: BoardEntry[] = tasks.map((task) => ({
      id: `task_${task.id}`,
      kind: 'task',
      title: task.title,
      metaPrefix: task.actualMinutes ? 'التركيز:' : 'مهمة',
      metaValue: task.actualMinutes ? `${task.actualMinutes} د` : undefined,
      column: getColumnForTask(task),
      task,
    }));
    return [...msEntries, ...taskEntries];
  }, [milestones, tasks, activeMilestoneIndex]);

  const handleToggleQuick = async (entry: BoardEntry, e: React.MouseEvent) => {
    e.stopPropagation();
    if (readOnly) return;
    if (entry.milestone) {
      await toggleMilestoneCompletion(entry.milestone.id);
      onChanged();
    } else if (entry.task) {
      await toggleTaskCompletion(entry.task.id);
      onChanged();
    }
  };

  const visibleColumns =
    mobileFilter === 'all'
      ? BOARD_COLUMNS
      : BOARD_COLUMNS.filter((col) => col.key === mobileFilter);

  return (
    <div className="space-y-3 font-['Tajawal'] tracking-normal">
      {/* Mobile Quick Column Filter */}
      <div className="flex md:hidden items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5">
        <button
          type="button"
          onClick={() => setMobileFilter('all')}
          className={cn(
            'snap-start shrink-0 min-h-9 px-3 rounded-xl border text-xs font-bold cursor-pointer',
            mobileFilter === 'all'
              ? 'bg-space-soft border-space-border text-space-text'
              : 'bg-bg-surface border-border-default text-text-muted'
          )}
        >
          الكل
        </button>
        {BOARD_COLUMNS.map((col) => {
          const count = entries.filter((e) => e.column === col.key).length;
          const active = mobileFilter === col.key;
          return (
            <button
              key={col.key}
              type="button"
              onClick={() => setMobileFilter(col.key)}
              className={cn(
                'snap-start shrink-0 min-h-9 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer',
                active
                  ? 'bg-space-soft border-space-border text-space-text'
                  : 'bg-bg-surface border-border-default text-text-muted'
              )}
            >
              <span>{col.label}</span>
              <span className="font-mono tabular-nums text-[11px]">{count}</span>
            </button>
          );
        })}
      </div>

      {/* 3 Calm Columns: Horizontal snap-x on mobile, 3-col grid on md+ */}
      <div
        className={cn(
          'flex md:grid gap-4 overflow-x-auto md:overflow-visible snap-x snap-mandatory pb-2 md:pb-0',
          mobileFilter === 'all' ? 'md:grid-cols-3' : 'md:grid-cols-3'
        )}
      >
        {(mobileFilter === 'all' ? BOARD_COLUMNS : visibleColumns).map((col) => {
          const colItems = entries.filter((e) => e.column === col.key);
          return (
            <section
              key={col.key}
              className={cn(
                'snap-center shrink-0 md:shrink rounded-2xl border border-border-default bg-bg-subtle/40 p-3 flex flex-col gap-2.5 min-h-[220px]',
                mobileFilter === 'all' ? 'w-[84vw] sm:w-[320px] md:w-auto' : 'w-full'
              )}
            >
              <header className="flex items-center justify-between px-1">
                <span className="inline-flex items-center gap-2 text-xs font-black text-text-primary">
                  <span className={cn('size-2 rounded-full', col.accentDot)} />
                  <span>{col.label}</span>
                </span>
                <span className="font-mono tabular-nums text-[11px] font-bold text-text-muted">
                  {colItems.length}
                </span>
              </header>

              {colItems.length === 0 ? (
                <div className="flex-1 rounded-xl border border-dashed border-border-default flex items-center justify-center p-4 text-[11px] text-text-muted">
                  لا توجد عناصر
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {colItems.map((entry) => {
                    const done = entry.column === 'done';
                    const active = entry.column === 'in_progress';
                    return (
                      <motion.div
                        key={entry.id}
                        layout="position"
                        onClick={() => {
                          if (readOnly) return;
                          if (entry.milestone) onOpenProofMilestone(entry.milestone);
                          else if (entry.task) onOpenProofTask(entry.task);
                        }}
                        className={cn(
                          'rounded-xl border bg-bg-surface p-3 text-right transition-colors',
                          active ? 'border-space-border' : 'border-border-default',
                          !readOnly && 'cursor-pointer hover:border-space-primary'
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <span className="block text-[11px] font-bold text-text-muted">
                              {entry.metaPrefix}{' '}
                              {entry.metaValue && (
                                <span className="font-mono tabular-nums">{entry.metaValue}</span>
                              )}
                            </span>
                            <p
                              className={cn(
                                'text-xs font-bold leading-snug m-0',
                                done ? 'line-through text-text-muted' : 'text-text-primary'
                              )}
                            >
                              {entry.title}
                            </p>
                          </div>

                          <button
                            type="button"
                            disabled={readOnly}
                            aria-label={done ? `إعادة فتح ${entry.title}` : `إتمام ${entry.title}`}
                            onClick={(e) => void handleToggleQuick(entry, e)}
                            className={cn(
                              'size-7 rounded-lg flex items-center justify-center shrink-0',
                              readOnly ? 'cursor-default' : 'cursor-pointer hover:bg-bg-subtle'
                            )}
                          >
                            {done ? (
                              <CheckCircle className="size-4.5 text-success-text" weight="duotone" />
                            ) : active ? (
                              <Sparkle className="size-4 text-space-text" weight="duotone" />
                            ) : (
                              <Lock className="size-3.5 text-text-muted" weight="duotone" />
                            )}
                          </button>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
};
