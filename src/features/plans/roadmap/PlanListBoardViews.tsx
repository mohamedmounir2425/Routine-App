import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle, Circle, GraduationCap, Lock, Sparkle } from '@phosphor-icons/react';
import {
  CalendarCheck2,
  CalendarPlus,
  ChevronDown,
  GripVertical,
  Play,
  Plus,
  SlidersHorizontal,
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
import type { DayPlan, GoalPlan, LearningItem, LifeSpaceId, LifeTask, PlanMilestone } from '../../../types';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { DatePicker } from '../../../components/ui/date-picker';
import { FormSelectPicker } from '../../../components/ui/form-primitives';
import { blurActiveElement } from '../../../hooks/useVisualViewport';
import { cn } from '../../../lib/utils';
import { planCategoryToSpaceId } from '../planCategoryTheme';
import { TaskSchedulePopover } from './TaskSchedulePopover';
import {
  GOAL_TASK_SPACE_OPTIONS,
  SPACE_BADGE_MAP,
  computeBoardDropTaskPatch,
  type BoardColumnKey,
} from './planBoardUtils';

export interface PlanDetailPanelProps {
  plan: GoalPlan;
  milestones: PlanMilestone[];
  tasks: LifeTask[];
  courses: LearningItem[];
  activeMilestoneIndex: number;
  dayPlan?: DayPlan;
  todayStr: string;
  readOnly: boolean;
  onOpenMilestoneDrawer: (ms: PlanMilestone) => void;
  onOpenProofMilestone: (ms: PlanMilestone) => void;
  onOpenProofTask: (task: LifeTask) => void;
  onOpenProofCourse: (course: LearningItem) => void;
  onChanged: () => void;
}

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

/* =========================================================================
   1. EXPANDABLE CLICKUP-STYLE EXECUTION LIST
   ========================================================================= */

export const PlanListViewPanel: React.FC<PlanDetailPanelProps> = ({
  plan,
  milestones,
  tasks,
  courses,
  activeMilestoneIndex,
  dayPlan,
  todayStr,
  readOnly,
  onOpenMilestoneDrawer,
  onOpenProofMilestone,
  onOpenProofTask,
  onOpenProofCourse,
  onChanged,
}) => {
  const [expandedMsIds, setExpandedMsIds] = useState<Set<string>>(() => new Set());
  const autoExpandedOnceRef = useRef(false);

  const [quickMsTitle, setQuickMsTitle] = useState('');
  const [addingMs, setAddingMs] = useState(false);
  const [msChildDrafts, setMsChildDrafts] = useState<Record<string, string>>({});
  const [deleteMsTarget, setDeleteMsTarget] = useState<PlanMilestone | null>(null);

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [draftTaskTitle, setDraftTaskTitle] = useState('');
  const [draftTaskMsId, setDraftTaskMsId] = useState('');
  const [draftTaskSpace, setDraftTaskSpace] = useState<LifeSpaceId>(() =>
    planCategoryToSpaceId(plan.category)
  );
  const [draftTaskDue, setDraftTaskDue] = useState(todayStr);
  const [discardTaskOpen, setDiscardTaskOpen] = useState(false);

  // Auto-expand the active milestone once on initial load so user sees child tasks immediately
  useEffect(() => {
    if (autoExpandedOnceRef.current || milestones.length === 0) return;
    const targetMs = milestones[activeMilestoneIndex >= 0 ? activeMilestoneIndex : 0];
    if (targetMs) {
      setExpandedMsIds(new Set([targetMs.id]));
      autoExpandedOnceRef.current = true;
    }
  }, [milestones, activeMilestoneIndex]);

  const milestoneOptions = useMemo(
    () => milestones.map((m, idx) => ({ value: m.id, label: `${idx + 1}. ${m.title}` })),
    [milestones]
  );

  const unassignedTasks = useMemo(
    () => tasks.filter((t) => !t.milestoneId || !milestones.some((m) => m.id === t.milestoneId)),
    [tasks, milestones]
  );

  const toggleExpand = (msId: string) => {
    setExpandedMsIds((prev) => {
      const next = new Set(prev);
      if (next.has(msId)) next.delete(msId);
      else next.add(msId);
      return next;
    });
  };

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

  const handleAddChildTaskInline = async (ms: PlanMilestone, e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const clean = (msChildDrafts[ms.id] ?? '').trim();
    if (!clean) return;
    await saveTask({
      id: `task_ms_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      spaceId: planCategoryToSpaceId(plan.category),
      planId: plan.id,
      milestoneId: ms.id,
      sourceType: 'plan',
      sourceId: plan.id,
      title: clean,
      priority: 'medium',
      status: 'TODO',
      dueDate: todayStr,
      isCompleted: false,
      createdAt: new Date().toISOString(),
    });
    setMsChildDrafts((prev) => ({ ...prev, [ms.id]: '' }));
    toast.success(`أُضيفت مهمة داخل «${ms.title}»`);
    onChanged();
  };

  const handleDeleteMilestoneConfirmed = async () => {
    if (!deleteMsTarget) return;
    await deleteMilestone(deleteMsTarget.id);
    toast.success('تم حذف المحطة مع الإبقاء على مهامها المرتبطة');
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

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const clean = draftTaskTitle.trim();
    if (!clean) return;
    await saveTask({
      id: `task_plan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      spaceId: draftTaskSpace,
      title: clean,
      dueDate: draftTaskDue || undefined,
      priority: 'medium',
      status: 'TODO',
      isCompleted: false,
      sourceType: 'plan',
      sourceId: plan.id,
      planId: plan.id,
      milestoneId: draftTaskMsId || undefined,
      createdAt: new Date().toISOString(),
    });
    toast.success(`تمت إضافة المهمة «${clean}»`);
    blurActiveElement();
    setDraftTaskTitle('');
    setDraftTaskMsId('');
    setDraftTaskDue(todayStr);
    setDiscardTaskOpen(false);
    setTaskModalOpen(false);
    onChanged();
  };

  const renderTaskRow = (task: LifeTask, indented = false) => {
    const spaceMeta = SPACE_BADGE_MAP[task.spaceId] ?? SPACE_BADGE_MAP.plans;
    const inToday = isItemSelectedForDay(dayPlan, buildTaskRefKey(task.id));
    return (
      <div
        key={task.id}
        className={cn(
          'flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 py-2 border-b border-[var(--pl-border)] last:border-b-0 hover:bg-[var(--pl-bg-surface-hover)]/50 transition-colors',
          indented ? 'ps-10 pe-3 sm:ps-12 sm:pe-4' : 'px-3 sm:px-4'
        )}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            disabled={readOnly}
            aria-label={task.isCompleted ? `إعادة فتح ${task.title}` : `إتمام ${task.title}`}
            onClick={() => void handleToggleTask(task)}
            className={cn(
              'size-8 rounded-lg flex items-center justify-center shrink-0',
              readOnly ? 'cursor-default' : 'cursor-pointer hover:bg-[var(--pl-bg-subtle)]'
            )}
          >
            {task.isCompleted ? (
              <CheckCircle className="size-4.5 text-[var(--pl-on-track)]" weight="duotone" />
            ) : (
              <Circle className="size-4.5 text-[var(--pl-text-muted)]" weight="regular" />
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
                'block text-xs font-bold truncate',
                task.isCompleted
                  ? 'line-through text-[var(--pl-text-muted)]'
                  : 'text-[var(--pl-text-primary)]'
              )}
            >
              {task.title}
            </span>
          </button>

          <span className={cn('px-1.5 py-0.5 rounded-md border text-[10px] font-bold shrink-0', spaceMeta.badgeClass)}>
            {spaceMeta.label}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 ps-10 sm:ps-0">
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
              title={inToday ? 'إزالة من اليوم' : 'أضف ليومي'}
              className={cn(
                'min-h-8 min-w-8 px-2 rounded-lg border text-[10.5px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors',
                inToday
                  ? 'bg-success-soft border-success-border text-success-text'
                  : 'bg-[var(--pl-bg-subtle)] border-[var(--pl-border)] text-[var(--pl-text-secondary)] hover:text-[var(--pl-text-primary)]'
              )}
            >
              {inToday ? <CalendarCheck2 className="size-3.5" /> : <CalendarPlus className="size-3.5" />}
              <span className="hidden lg:inline">{inToday ? 'في يومي' : 'ليومي'}</span>
            </button>
          )}
          {!readOnly && (
            <button
              type="button"
              onClick={() => onOpenProofTask(task)}
              className="min-h-8 px-2 rounded-lg text-[10.5px] font-bold text-[var(--pl-accent)] hover:bg-[var(--pl-accent-soft)] cursor-pointer transition-colors inline-flex items-center gap-1"
            >
              <Play className="size-3" />
              <span className="hidden sm:inline">جلسة</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div dir="rtl" className="space-y-5 font-['Tajawal'] tracking-normal">
      {/* Expandable Milestones List */}
      <section className="rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] overflow-hidden shadow-[var(--pl-shadow-card)]">
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--pl-border)]">
          <h2 className="text-sm font-black text-[var(--pl-text-primary)] m-0">
            المراحل والمحطات{' '}
            <span className="font-mono tabular-nums text-xs font-bold text-[var(--pl-text-muted)]">
              ({milestones.filter((m) => m.isCompleted).length}/{milestones.length})
            </span>
          </h2>
          {!readOnly && (
            <span className="hidden md:inline text-[11px] text-[var(--pl-text-muted)]">
              اضغط على اسم المحطة لفتح التفاصيل والتواريخ والاعتماديات
            </span>
          )}
        </div>

        {milestones.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-[var(--pl-text-muted)]">
            لا توجد محطات بعد — أضف أول محطة من السطر بالأسفل.
          </div>
        ) : (
          <div className="divide-y divide-[var(--pl-border)]">
            {milestones.map((ms, idx) => {
              const isActive = !ms.isCompleted && idx === activeMilestoneIndex;
              const isExpanded = expandedMsIds.has(ms.id);
              const msTasks = tasks.filter((t) => t.milestoneId === ms.id);
              const msDoneTasks = msTasks.filter((t) => t.isCompleted).length;

              return (
                <div key={ms.id}>
                  <div
                    className={cn(
                      'flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 transition-colors',
                      isActive ? 'bg-[var(--pl-accent-soft)]/30' : 'hover:bg-[var(--pl-bg-surface-hover)]/45'
                    )}
                  >
                    <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-label={isExpanded ? `طي مهام ${ms.title}` : `عرض مهام ${ms.title}`}
                        onClick={() => toggleExpand(ms.id)}
                        className="grid size-8 place-items-center rounded-lg text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)] hover:bg-[var(--pl-bg-subtle)] shrink-0 cursor-pointer"
                      >
                        <ChevronDown className={cn('size-4 transition-transform', isExpanded && 'rotate-180')} />
                      </button>

                      <button
                        type="button"
                        disabled={readOnly}
                        aria-label={ms.isCompleted ? `إلغاء إتمام ${ms.title}` : `إتمام ${ms.title}`}
                        onClick={() => void handleToggleMilestone(ms)}
                        className={cn(
                          'size-8 rounded-lg flex items-center justify-center shrink-0 transition-colors',
                          readOnly ? 'cursor-default' : 'cursor-pointer hover:bg-[var(--pl-bg-subtle)]'
                        )}
                      >
                        {ms.isCompleted ? (
                          <CheckCircle className="size-5 text-[var(--pl-on-track)]" weight="duotone" />
                        ) : isActive ? (
                          <Sparkle className="size-5 text-[var(--pl-accent)]" weight="duotone" />
                        ) : (
                          <Circle className="size-5 text-[var(--pl-text-muted)]" weight="regular" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenMilestoneDrawer(ms)}
                        className="min-w-0 flex-1 text-right bg-transparent border-0 p-0 flex flex-wrap items-center gap-1.5 cursor-pointer"
                      >
                        <span className="font-mono tabular-nums text-[11px] font-bold text-[var(--pl-text-muted)]">
                          {idx + 1}.
                        </span>
                        <span
                          className={cn(
                            'text-xs sm:text-sm font-bold truncate',
                            ms.isCompleted
                              ? 'line-through text-[var(--pl-text-muted)]'
                              : 'text-[var(--pl-text-primary)]'
                          )}
                        >
                          {ms.title}
                        </span>
                        {isActive && (
                          <span className="inline-flex items-center rounded-md bg-[var(--pl-accent)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--pl-accent-fg)] shrink-0">
                            الحالية
                          </span>
                        )}
                        {ms.targetDate && (
                          <span className="text-[10.5px] font-mono tabular-nums text-[var(--pl-text-muted)] bg-[var(--pl-bg-subtle)] px-1.5 py-0.5 rounded-md shrink-0">
                            {ms.targetDate}
                          </span>
                        )}
                        {msTasks.length > 0 && (
                          <span className="text-[10.5px] font-mono tabular-nums font-bold text-[var(--pl-text-secondary)] bg-[var(--pl-bg-subtle)] px-1.5 py-0.5 rounded-md shrink-0">
                            {msDoneTasks}/{msTasks.length} مهام
                          </span>
                        )}
                      </button>
                    </div>

                    {!readOnly && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenProofMilestone(ms)}
                          className="min-h-8 px-2.5 rounded-lg text-[11px] font-bold text-[var(--pl-accent)] hover:bg-[var(--pl-accent-soft)] cursor-pointer transition-colors"
                        >
                          جلسة
                        </button>
                        <button
                          type="button"
                          aria-label={`تفاصيل ${ms.title}`}
                          onClick={() => onOpenMilestoneDrawer(ms)}
                          className="size-8 rounded-lg text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)] hover:bg-[var(--pl-bg-subtle)] flex items-center justify-center cursor-pointer"
                        >
                          <SlidersHorizontal className="size-3.5" strokeWidth={1.85} />
                        </button>
                        <button
                          type="button"
                          aria-label={`حذف ${ms.title}`}
                          onClick={() => setDeleteMsTarget(ms)}
                          className="size-8 rounded-lg text-[var(--pl-text-muted)] hover:text-danger-text hover:bg-danger-soft flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="size-3.5" strokeWidth={1.85} />
                        </button>
                      </div>
                    )}
                  </div>

                  <AnimatePresence initial={false}>
                    {isExpanded && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.16 }}
                        className="overflow-hidden bg-[var(--pl-bg-subtle)]/35 border-t border-[var(--pl-border)]"
                      >
                        {msTasks.length > 0 && (
                          <div>{msTasks.map((t) => renderTaskRow(t, true))}</div>
                        )}
                        {!readOnly && (
                          <form
                            onSubmit={(e) => void handleAddChildTaskInline(ms, e)}
                            className="flex items-center gap-2 ps-10 pe-3 sm:ps-12 sm:pe-4 py-2"
                          >
                            <Plus className="size-3.5 text-[var(--pl-text-muted)] shrink-0" />
                            <input
                              type="text"
                              value={msChildDrafts[ms.id] ?? ''}
                              onChange={(e) =>
                                setMsChildDrafts((prev) => ({ ...prev, [ms.id]: e.target.value }))
                              }
                              placeholder="أضف مهمة داخل هذه المحطة…"
                              className="flex-1 min-w-0 min-h-8 bg-transparent text-xs text-[var(--pl-text-primary)] placeholder:text-[var(--pl-text-muted)] focus:outline-none"
                            />
                            {(msChildDrafts[ms.id] ?? '').trim() && (
                              <button
                                type="submit"
                                className="min-h-8 px-2.5 rounded-lg bg-[var(--pl-accent)] text-[var(--pl-accent-fg)] text-[11px] font-bold cursor-pointer shrink-0"
                              >
                                إضافة
                              </button>
                            )}
                          </form>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        )}

        {!readOnly && (
          <form
            onSubmit={(e) => void handleQuickAddMilestone(e)}
            className="flex items-center gap-2 border-t border-[var(--pl-border)] px-4 py-2.5 bg-[var(--pl-bg-subtle)]/50"
          >
            <Plus className="size-4 text-[var(--pl-text-muted)] shrink-0" strokeWidth={1.75} />
            <input
              type="text"
              value={quickMsTitle}
              onChange={(e) => setQuickMsTitle(e.target.value)}
              placeholder="أضف محطة رئيسية جديدة…"
              className="flex-1 min-w-0 min-h-9 bg-transparent text-xs sm:text-sm text-[var(--pl-text-primary)] placeholder:text-[var(--pl-text-muted)] focus:outline-none"
            />
            {quickMsTitle.trim() && (
              <button
                type="submit"
                disabled={addingMs}
                className="min-h-9 px-3 rounded-lg bg-[var(--pl-accent)] text-[var(--pl-accent-fg)] text-xs font-bold cursor-pointer shrink-0 disabled:opacity-50"
              >
                إضافة
              </button>
            )}
          </form>
        )}
      </section>

      {/* Unassigned Goal Tasks */}
      <section className="rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] overflow-hidden shadow-[var(--pl-shadow-card)]">
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--pl-border)]">
          <h2 className="text-sm font-black text-[var(--pl-text-primary)] m-0">
            مهام أخرى مرتبطة بالهدف{' '}
            <span className="font-mono tabular-nums text-xs font-bold text-[var(--pl-text-muted)]">
              ({unassignedTasks.filter((t) => t.isCompleted).length}/{unassignedTasks.length})
            </span>
          </h2>
          {!readOnly && (
            <button
              type="button"
              onClick={() => {
                setDraftTaskSpace(planCategoryToSpaceId(plan.category));
                setDraftTaskDue(todayStr);
                setTaskModalOpen(true);
              }}
              className="min-h-9 px-3 rounded-xl bg-[var(--pl-bg-subtle)] hover:bg-[var(--pl-accent-soft)] hover:text-[var(--pl-accent)] text-[var(--pl-text-primary)] text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Plus className="size-3.5" strokeWidth={1.75} />
              <span>مهمة جديدة</span>
            </button>
          )}
        </div>

        {unassignedTasks.length === 0 ? (
          <div className="px-4 py-5 text-center text-xs text-[var(--pl-text-muted)]">
            لا توجد مهام غير موزعة على المحطات حالياً.
          </div>
        ) : (
          <div>{unassignedTasks.map((task) => renderTaskRow(task, false))}</div>
        )}
      </section>

      {/* Linked Courses Section */}
      {courses.length > 0 && (
        <section className="rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] overflow-hidden shadow-[var(--pl-shadow-card)]">
          <div className="px-4 py-3 border-b border-[var(--pl-border)]">
            <h2 className="text-sm font-black text-[var(--pl-text-primary)] m-0">
              الدورات والكتب المرتبطة{' '}
              <span className="font-mono tabular-nums text-xs font-bold text-[var(--pl-text-muted)]">
                ({courses.length})
              </span>
            </h2>
          </div>
          <ul className="divide-y divide-[var(--pl-border)] m-0 p-0 list-none">
            {courses.map((course) => (
              <li key={course.id}>
                <button
                  type="button"
                  onClick={() => {
                    if (!readOnly) onOpenProofCourse(course);
                  }}
                  className={cn(
                    'w-full flex items-center justify-between gap-3 px-4 py-3 text-right transition-colors',
                    readOnly ? 'cursor-default' : 'cursor-pointer hover:bg-[var(--pl-bg-surface-hover)]/60'
                  )}
                >
                  <span className="inline-flex items-center gap-2.5 min-w-0">
                    <GraduationCap className="size-4.5 text-indigo-500 shrink-0" weight="duotone" />
                    <span className="text-xs sm:text-sm font-bold text-[var(--pl-text-primary)] truncate">
                      {course.title}
                    </span>
                  </span>
                  <span className="font-mono tabular-nums text-xs font-bold text-[var(--pl-text-muted)] shrink-0">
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
        title="مهمة مرتبطة بالهدف"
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

          <div className="space-y-1.5">
            <span className="block text-xs font-bold text-text-secondary">المساحة الأصلية</span>
            <div className="flex flex-wrap gap-1.5">
              {GOAL_TASK_SPACE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDraftTaskSpace(opt.id)}
                  className={cn(
                    'min-h-8.5 px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer',
                    draftTaskSpace === opt.id
                      ? opt.badgeClass
                      : 'bg-bg-subtle border-border-default text-text-muted'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-bold text-text-secondary">التاريخ</span>
            <DatePicker
              value={draftTaskDue || null}
              onChange={(iso) => setDraftTaskDue(iso || '')}
              presetContext="schedule"
              placeholder="اختر تاريخاً…"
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
        description="سيتم حذف المحطة مع الإبقاء على مهامها المرتبطة (تُفك فقط من المحطة)."
        confirmLabel="حذف"
        cancelLabel="تراجع"
        onConfirm={() => void handleDeleteMilestoneConfirmed()}
        onCancel={() => setDeleteMsTarget(null)}
      />
    </div>
  );
};

/* =========================================================================
   2. DRAG-AND-DROP KANBAN BOARD (@dnd-kit/core)
   ========================================================================= */

const BOARD_COLUMNS: Array<{
  key: BoardColumnKey;
  label: string;
  accentDot: string;
}> = [
  { key: 'todo', label: 'القادمة', accentDot: 'bg-border-strong' },
  { key: 'in_progress', label: 'قيد التنفيذ', accentDot: 'bg-[var(--pl-accent)]' },
  { key: 'done', label: 'مكتملة', accentDot: 'bg-[var(--pl-on-track)]' },
];

interface DraggableBoardCardProps {
  entry: BoardEntry;
  readOnly: boolean;
  inToday: boolean;
  onCardClick: () => void;
  onToggleQuick: (e: React.MouseEvent) => void;
  onToggleToday?: (e: React.MouseEvent) => void;
}

const DraggableBoardCard: React.FC<DraggableBoardCardProps> = ({
  entry,
  readOnly,
  inToday,
  onCardClick,
  onToggleQuick,
  onToggleToday,
}) => {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: entry.id,
    disabled: readOnly,
  });

  const done = entry.column === 'done';
  const active = entry.column === 'in_progress';
  const spaceMeta = entry.task ? SPACE_BADGE_MAP[entry.task.spaceId] ?? SPACE_BADGE_MAP.plans : null;

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={onCardClick}
      className={cn(
        'rounded-xl border bg-[var(--pl-bg-surface)] p-3 text-right transition-all touch-none select-none space-y-2',
        active ? 'border-[var(--pl-accent-border)]' : 'border-[var(--pl-border)]',
        !readOnly && 'cursor-grab active:cursor-grabbing hover:border-[var(--pl-accent)]',
        isDragging && 'opacity-35 ring-2 ring-[var(--pl-accent)]/40'
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-[var(--pl-text-muted)]">
            {!readOnly && <GripVertical className="size-3 shrink-0 opacity-50" />}
            <span>
              {entry.metaPrefix}{' '}
              {entry.metaValue && (
                <span className="font-mono tabular-nums">{entry.metaValue}</span>
              )}
            </span>
          </div>
          <p
            className={cn(
              'text-xs font-bold leading-snug m-0',
              done ? 'line-through text-[var(--pl-text-muted)]' : 'text-[var(--pl-text-primary)]'
            )}
          >
            {entry.title}
          </p>
        </div>

        <button
          type="button"
          disabled={readOnly}
          aria-label={done ? `إعادة فتح ${entry.title}` : `إتمام ${entry.title}`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onToggleQuick}
          className={cn(
            'size-7 rounded-lg flex items-center justify-center shrink-0',
            readOnly ? 'cursor-default' : 'cursor-pointer hover:bg-[var(--pl-bg-subtle)]'
          )}
        >
          {done ? (
            <CheckCircle className="size-4.5 text-[var(--pl-on-track)]" weight="duotone" />
          ) : active ? (
            <Sparkle className="size-4 text-[var(--pl-accent)]" weight="duotone" />
          ) : (
            <Lock className="size-3.5 text-[var(--pl-text-muted)]" weight="duotone" />
          )}
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {spaceMeta && (
            <span className={cn('px-1.5 py-0.5 rounded-md border text-[10px] font-bold', spaceMeta.badgeClass)}>
              {spaceMeta.label}
            </span>
          )}
          {entry.milestone?.targetDate && (
            <span className="px-1.5 py-0.5 rounded-md bg-[var(--pl-bg-subtle)] text-[var(--pl-text-muted)] text-[10px] font-mono tabular-nums font-bold">
              {entry.milestone.targetDate}
            </span>
          )}
        </div>

        {entry.task && !done && !readOnly && onToggleToday && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onToggleToday}
            title={inToday ? 'إزالة من اليوم' : 'أضف ليومي'}
            className={cn(
              'grid size-7 place-items-center rounded-lg border cursor-pointer transition-colors',
              inToday
                ? 'bg-success-soft border-success-border text-success-text'
                : 'bg-[var(--pl-bg-subtle)] border-[var(--pl-border)] text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)]'
            )}
          >
            {inToday ? <CalendarCheck2 className="size-3.5" /> : <CalendarPlus className="size-3.5" />}
          </button>
        )}
      </div>
    </div>
  );
};

interface DroppableBoardColumnProps {
  colKey: BoardColumnKey;
  label: string;
  accentDot: string;
  count: number;
  isFullWidth: boolean;
  children: React.ReactNode;
}

const DroppableBoardColumn: React.FC<DroppableBoardColumnProps> = ({
  colKey,
  label,
  accentDot,
  count,
  isFullWidth,
  children,
}) => {
  const { setNodeRef, isOver } = useDroppable({ id: colKey });
  return (
    <section
      ref={setNodeRef}
      className={cn(
        'snap-center shrink-0 md:shrink rounded-2xl border p-3 flex flex-col gap-2.5 min-h-[240px] transition-all',
        isOver
          ? 'border-[var(--pl-accent)] bg-[var(--pl-accent-soft)]/30 ring-2 ring-[var(--pl-accent)]/35'
          : 'border-[var(--pl-border)] bg-[var(--pl-bg-subtle)]/45',
        isFullWidth ? 'w-full' : 'w-[84vw] sm:w-[320px] md:w-auto'
      )}
    >
      <header className="flex items-center justify-between px-1">
        <span className="inline-flex items-center gap-2 text-xs font-black text-[var(--pl-text-primary)]">
          <span className={cn('size-2 rounded-full', accentDot)} />
          <span>{label}</span>
        </span>
        <span className="font-mono tabular-nums text-[11px] font-bold text-[var(--pl-text-muted)]">
          {count}
        </span>
      </header>
      {children}
    </section>
  );
};

export const PlanBoardViewPanel: React.FC<PlanDetailPanelProps> = ({
  milestones,
  tasks,
  activeMilestoneIndex,
  dayPlan,
  todayStr,
  readOnly,
  onOpenMilestoneDrawer,
  onOpenProofTask,
  onChanged,
}) => {
  const [mobileFilter, setMobileFilter] = useState<'all' | BoardColumnKey>('all');
  const [activeDragId, setActiveDragId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor)
  );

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

  const activeDragEntry = useMemo(
    () => (activeDragId ? entries.find((e) => e.id === activeDragId) ?? null : null),
    [activeDragId, entries]
  );

  const handleToggleQuick = async (entry: BoardEntry, e: React.MouseEvent) => {
    e.stopPropagation();
    if (readOnly) return;
    if (entry.milestone) {
      await toggleMilestoneCompletion(entry.milestone.id);
      onChanged();
    } else if (entry.task) {
      await toggleTaskCompletion(entry.task.id, todayStr);
      onChanged();
    }
  };

  const handleToggleToday = async (task: LifeTask, e: React.MouseEvent) => {
    e.stopPropagation();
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

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveDragId(null);
    if (readOnly || !event.over) return;

    const dragId = String(event.active.id);
    const overId = String(event.over.id);
    const entry = entries.find((e) => e.id === dragId);
    if (!entry) return;

    const targetCol: BoardColumnKey | null =
      overId === 'todo' || overId === 'in_progress' || overId === 'done'
        ? overId
        : entries.find((e) => e.id === overId)?.column ?? null;

    if (!targetCol || targetCol === entry.column) return;

    if (entry.task) {
      const patched = computeBoardDropTaskPatch(entry.task, targetCol);
      await saveTask(patched);
      const colLabel = BOARD_COLUMNS.find((c) => c.key === targetCol)?.label ?? targetCol;
      toast.success(`نُقلت المهمة إلى «${colLabel}»`);
      onChanged();
      return;
    }

    if (entry.milestone) {
      const wasDone = Boolean(entry.milestone.isCompleted);
      const shouldBeDone = targetCol === 'done';
      if (wasDone !== shouldBeDone) {
        await toggleMilestoneCompletion(entry.milestone.id);
        toast.success(
          shouldBeDone ? `تم إنجاز محطة «${entry.milestone.title}»` : `أُعيد فتح «${entry.milestone.title}»`
        );
        onChanged();
      }
    }
  };

  const visibleColumns =
    mobileFilter === 'all'
      ? BOARD_COLUMNS
      : BOARD_COLUMNS.filter((col) => col.key === mobileFilter);

  return (
    <div dir="rtl" className="space-y-3 font-['Tajawal'] tracking-normal">
      {/* Mobile Quick Column Filter */}
      <div className="flex md:hidden items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5">
        <button
          type="button"
          onClick={() => setMobileFilter('all')}
          className={cn(
            'snap-start shrink-0 min-h-9 px-3 rounded-xl border text-xs font-bold cursor-pointer',
            mobileFilter === 'all'
              ? 'bg-[var(--pl-accent-soft)] border-[var(--pl-accent-border)] text-[var(--pl-accent)]'
              : 'bg-[var(--pl-bg-surface)] border-[var(--pl-border)] text-[var(--pl-text-muted)]'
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
                  ? 'bg-[var(--pl-accent-soft)] border-[var(--pl-accent-border)] text-[var(--pl-accent)]'
                  : 'bg-[var(--pl-bg-surface)] border-[var(--pl-border)] text-[var(--pl-text-muted)]'
              )}
            >
              <span>{col.label}</span>
              <span className="font-mono tabular-nums text-[11px]">{count}</span>
            </button>
          );
        })}
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={(event) => void handleDragEnd(event)}
      >
        <div className="flex md:grid md:grid-cols-3 gap-4 overflow-x-auto md:overflow-visible snap-x snap-mandatory pb-2 md:pb-0">
          {visibleColumns.map((col) => {
            const colItems = entries.filter((e) => e.column === col.key);
            return (
              <DroppableBoardColumn
                key={col.key}
                colKey={col.key}
                label={col.label}
                accentDot={col.accentDot}
                count={colItems.length}
                isFullWidth={mobileFilter !== 'all'}
              >
                {colItems.length === 0 ? (
                  <div className="flex-1 rounded-xl border border-dashed border-[var(--pl-border)] flex items-center justify-center p-4 text-[11px] text-[var(--pl-text-muted)]">
                    اسحب عنصراً إلى هنا
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {colItems.map((entry) => (
                      <DraggableBoardCard
                        key={entry.id}
                        entry={entry}
                        readOnly={readOnly}
                        inToday={entry.task ? isItemSelectedForDay(dayPlan, buildTaskRefKey(entry.task.id)) : false}
                        onCardClick={() => {
                          if (entry.milestone) onOpenMilestoneDrawer(entry.milestone);
                          else if (entry.task && !readOnly) onOpenProofTask(entry.task);
                        }}
                        onToggleQuick={(e) => void handleToggleQuick(entry, e)}
                        onToggleToday={entry.task ? (e) => void handleToggleToday(entry.task!, e) : undefined}
                      />
                    ))}
                  </div>
                )}
              </DroppableBoardColumn>
            );
          })}
        </div>

        <DragOverlay>
          {activeDragEntry ? (
            <div
              dir="rtl"
              className="rounded-xl border-2 border-[var(--pl-accent)] bg-[var(--pl-bg-surface)] p-3 shadow-[var(--pl-shadow-popover)] max-w-[280px] font-['Tajawal']"
            >
              <span className="block text-[10.5px] font-bold text-[var(--pl-text-muted)]">
                {activeDragEntry.metaPrefix} {activeDragEntry.metaValue}
              </span>
              <p className="text-xs font-bold text-[var(--pl-text-primary)] m-0 mt-0.5 truncate">
                {activeDragEntry.title}
              </p>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
};
