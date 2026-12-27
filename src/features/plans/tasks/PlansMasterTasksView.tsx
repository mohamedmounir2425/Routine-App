import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { liveQuery } from 'dexie';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  Calendar,
  CalendarCheck2,
  CalendarPlus,
  Check,
  ChevronDown,
  Edit3,
  ListChecks,
  MoreVertical,
  Plus,
  Repeat,
  Search,
  SlidersHorizontal,
  Target,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { db } from '../../../db/database';
import { SpaceShell } from '../../../components/layout/SpaceShell';
import type { DayPlan, GoalPlan, LifeSpaceId, LifeTask } from '../../../types';
import { deleteTask, saveTask, toggleTaskCompletion } from '../../../db/taskQueries';
import {
  addItemToDayPlan,
  buildTaskRefKey,
  getDayPlan,
  isItemSelectedForDay,
  removeItemFromDayPlan,
} from '../../../db/dayPlanQueries';
import { getLocalDateString } from '../../../utils/dateUtils';
import { cn } from '../../../lib/utils';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { DatePicker } from '../../../components/ui/date-picker';
import {
  FormFocusSection,
  FormSectionLauncher,
  FormSelectPicker,
  FormSummaryPill,
  useFormFocusSection,
} from '../../../components/ui/form-primitives';
import { blurActiveElement } from '../../../hooks/useVisualViewport';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../../components/ui/dropdown-menu';

const SPACE_OPTIONS: Array<{ id: LifeSpaceId; label: string; badgeClass: string }> = [
  { id: 'plans', label: 'الخطط', badgeClass: 'bg-space-soft text-space-text border-space-border' },
  { id: 'work', label: 'العمل', badgeClass: 'bg-info-soft text-info-text border-info-border' },
  { id: 'worship', label: 'العبادات', badgeClass: 'bg-success-soft text-success-text border-success-border' },
  { id: 'home', label: 'المنزل', badgeClass: 'bg-warning-soft text-warning-text border-warning-border' },
  { id: 'health', label: 'الصحة', badgeClass: 'bg-success-soft text-success-text border-success-border' },
];

const SPACE_MAP = Object.fromEntries(SPACE_OPTIONS.map((s) => [s.id, s])) as Record<
  LifeSpaceId,
  (typeof SPACE_OPTIONS)[number]
>;

export const PlansMasterTasksView: React.FC = () => {
  const todayStr = useMemo(() => getLocalDateString(), []);
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQuery = (searchParams.get('q') ?? '').trim();
  const quickInputRef = useRef<HTMLInputElement>(null);

  const [tasks, setTasks] = useState<LifeTask[]>([]);
  const [plans, setPlans] = useState<GoalPlan[]>([]);
  const [dayPlan, setDayPlan] = useState<DayPlan | undefined>(undefined);
  const [loading, setLoading] = useState(true);

  // Filters (spaceFilter synced with ?space= URL param for mobile 1-tap thumb strip)
  const rawSpace = searchParams.get('space');
  const spaceFilter: 'all' | LifeSpaceId =
    rawSpace === 'plans' ||
    rawSpace === 'work' ||
    rawSpace === 'worship' ||
    rawSpace === 'home' ||
    rawSpace === 'health'
      ? rawSpace
      : 'all';

  const setSpaceFilter = (nextSpace: 'all' | LifeSpaceId) => {
    setSearchParams(
      (curr) => {
        const next = new URLSearchParams(curr);
        if (nextSpace !== 'all') next.set('space', nextSpace);
        else next.delete('space');
        return next;
      },
      { replace: true }
    );
  };
  const [showRecurring, setShowRecurring] = useState(false); // Hidden by default (Anti-Noise!)
  const [showCompleted, setShowCompleted] = useState(false);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  // Quick-Add Bar State
  const [quickTitle, setQuickTitle] = useState('');
  const [quickSpace, setQuickSpace] = useState<LifeSpaceId>('plans');
  const [quickPlanId, setQuickPlanId] = useState<string>('');
  const [quickMaintenance, setQuickMaintenance] = useState(false);

  // Edit / Delete Overlays
  const editFocus = useFormFocusSection<'details' | 'plan'>(null);
  const [editingTask, setEditingTask] = useState<LifeTask | null>(null);
  const [editInitialSnap, setEditInitialSnap] = useState('');
  const [discardEditOpen, setDiscardEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editSpace, setEditSpace] = useState<LifeSpaceId>('plans');
  const [editPlanId, setEditPlanId] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [editMaint, setEditMaint] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<LifeTask | null>(null);

  useEffect(() => {
    const sub = liveQuery(async () => {
      const [allTasks, allPlans, dp] = await Promise.all([
        db.tasks.toArray(),
        db.plans.toArray(),
        getDayPlan(todayStr),
      ]);
      return { allTasks, allPlans, dp };
    }).subscribe({
      next: ({ allTasks, allPlans, dp }) => {
        setTasks(allTasks);
        setPlans(allPlans);
        setDayPlan(dp);
        setLoading(false);
      },
      error: (err) => {
        console.error('Failed to load master tasks:', err);
        setLoading(false);
      },
    });
    return () => sub.unsubscribe();
  }, [todayStr]);

  useEffect(() => {
    if (searchParams.get('new') !== '1') return;
    requestAnimationFrame(() => quickInputRef.current?.focus());
    setSearchParams(
      (curr) => {
        const next = new URLSearchParams(curr);
        next.delete('new');
        return next;
      },
      { replace: true }
    );
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    const onOpenFilters = () => setFilterSheetOpen(true);
    window.addEventListener('plans:open-filters', onOpenFilters);
    return () => window.removeEventListener('plans:open-filters', onOpenFilters);
  }, []);

  useEffect(() => {
    const count =
      (spaceFilter !== 'all' ? 1 : 0) + (showRecurring ? 1 : 0) + (showCompleted ? 1 : 0);
    window.dispatchEvent(new CustomEvent('plans:filter-count', { detail: { count } }));
  }, [spaceFilter, showRecurring, showCompleted]);

  const planMap = useMemo(() => new Map(plans.map((p) => [p.id, p])), [plans]);

  const isDone = (t: LifeTask) =>
    t.isRecurring ? (t.recurringCompletionDates ?? []).includes(todayStr) : t.isCompleted;

  const recurringCount = useMemo(
    () =>
      tasks.filter(
        (t) => t.isRecurring && (spaceFilter === 'all' || t.spaceId === spaceFilter)
      ).length,
    [tasks, spaceFilter]
  );

  const visibleTasks = useMemo(() => {
    const q = urlQuery.toLocaleLowerCase('ar');
    return tasks.filter((t) => {
      if (spaceFilter !== 'all' && t.spaceId !== spaceFilter) return false;
      if (!showRecurring && t.isRecurring) return false;
      if (!q) return true;
      const linkedTitle = t.planId ? (planMap.get(t.planId)?.title ?? '') : '';
      return `${t.title} ${linkedTitle}`.toLocaleLowerCase('ar').includes(q);
    });
  }, [tasks, spaceFilter, showRecurring, urlQuery, planMap]);

  const { todayOrSoon, otherOpen, completedTasks } = useMemo(() => {
    const todayArr: LifeTask[] = [];
    const openArr: LifeTask[] = [];
    const doneArr: LifeTask[] = [];

    for (const t of visibleTasks) {
      if (isDone(t)) {
        doneArr.push(t);
      } else if (t.dueDate && t.dueDate <= todayStr) {
        todayArr.push(t);
      } else {
        openArr.push(t);
      }
    }

    todayArr.sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));
    openArr.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    doneArr.sort((a, b) => (b.completedAt || b.createdAt).localeCompare(a.completedAt || a.createdAt));

    return { todayOrSoon: todayArr, otherOpen: openArr, completedTasks: doneArr };
  }, [visibleTasks, todayStr]);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!title) return;

    const newTask: LifeTask = {
      id: `task_master_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      spaceId: quickSpace,
      planId: quickPlanId || undefined,
      sourceType: quickPlanId ? 'plan' : 'manual',
      taskCategory: quickSpace === 'home' && quickMaintenance ? 'maintenance' : undefined,
      title,
      priority: 'medium',
      dueDate: todayStr,
      isCompleted: false,
      createdAt: new Date().toISOString(),
    };

    await saveTask(newTask);
    setQuickTitle('');
    toast.success(`أُضيفت إلى ${SPACE_MAP[quickSpace].label}`);
  };

  const handleToggleDone = async (task: LifeTask) => {
    const wasDone = isDone(task);
    await toggleTaskCompletion(task.id, todayStr);
    if (!wasDone) {
      toast.success(`تم إنجاز «${task.title}»`, {
        action: {
          label: 'تراجع',
          onClick: () => {
            void toggleTaskCompletion(task.id, todayStr);
          },
        },
      });
    }
  };

  const handleToggleToday = async (task: LifeTask) => {
    const refKey = buildTaskRefKey(task.id);
    const selected = isItemSelectedForDay(dayPlan, refKey);
    if (selected) {
      await removeItemFromDayPlan(todayStr, refKey);
      toast('أُزيلت من صفحة اليوم');
    } else {
      await addItemToDayPlan(todayStr, { refKey, sourceType: 'task', taskId: task.id });
      toast.success(`أُضيفت «${task.title}» إلى صفحة اليوم`);
    }
  };

  const openEdit = (task: LifeTask) => {
    const tTitle = task.title;
    const tSpace = task.spaceId;
    const tPlan = task.planId || '';
    const tDue = task.dueDate || '';
    const tMaint = task.taskCategory === 'maintenance';
    editFocus.closeSection();
    setEditingTask(task);
    setEditTitle(tTitle);
    setEditSpace(tSpace);
    setEditPlanId(tPlan);
    setEditDueDate(tDue);
    setEditMaint(tMaint);
    setEditInitialSnap(JSON.stringify({ tTitle, tSpace, tPlan, tDue, tMaint }));
    setDiscardEditOpen(false);
  };

  const isEditDirty = useMemo(() => {
    if (!editingTask || !editInitialSnap) return false;
    return (
      JSON.stringify({
        tTitle: editTitle,
        tSpace: editSpace,
        tPlan: editPlanId,
        tDue: editDueDate,
        tMaint: editMaint,
      }) !== editInitialSnap
    );
  }, [editingTask, editInitialSnap, editTitle, editSpace, editPlanId, editDueDate, editMaint]);

  const forceCloseEdit = () => {
    blurActiveElement();
    editFocus.closeSection();
    setDiscardEditOpen(false);
    setEditingTask(null);
  };

  const requestCloseEdit = () => {
    if (isEditDirty) {
      blurActiveElement();
      setDiscardEditOpen(true);
      return;
    }
    forceCloseEdit();
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTask || !editTitle.trim()) return;
    await saveTask({
      ...editingTask,
      title: editTitle.trim(),
      spaceId: editSpace,
      planId: editPlanId || undefined,
      dueDate: editDueDate || undefined,
      taskCategory: editSpace === 'home' ? (editMaint ? 'maintenance' : 'general') : editingTask.taskCategory,
      updatedAt: new Date().toISOString(),
    });
    forceCloseEdit();
    toast.success('تم تحديث المهمة ومزامنتها مع مساحتها');
  };

  const renderTaskRow = (task: LifeTask) => {
    const done = isDone(task);
    const spaceMeta = SPACE_MAP[task.spaceId] ?? SPACE_OPTIONS[0];
    const linkedPlan = task.planId ? planMap.get(task.planId) : undefined;
    const inToday = isItemSelectedForDay(dayPlan, buildTaskRefKey(task.id));
    const isOverdue = !done && Boolean(task.dueDate && task.dueDate < todayStr);

    return (
      <div
        key={task.id}
        className="flex items-center gap-2.5 px-3 py-2.5 sm:px-4 border-b border-border-subtle last:border-b-0 hover:bg-bg-subtle/50 transition-colors"
      >
        {/* Check Circle with 44px touch target */}
        <button
          type="button"
          onClick={() => void handleToggleDone(task)}
          aria-label={done ? 'إعادة فتح المهمة' : 'إتمام المهمة'}
          className="min-w-11 min-h-11 -m-1.5 flex items-center justify-center shrink-0 cursor-pointer"
        >
          <span
            className={cn(
              'size-6 rounded-full border-2 flex items-center justify-center transition-all',
              done
                ? 'bg-success-base border-success-base text-on-accent scale-95'
                : 'border-border-strong hover:border-space-primary'
            )}
          >
            {done && <Check className="size-3.5 stroke-[3]" />}
          </span>
        </button>

        {/* Task Content */}
        <div className="min-w-0 flex-1 space-y-1">
          <div className={cn('text-sm font-bold text-text-primary leading-snug break-words', done && 'line-through text-text-muted')}>
            {task.title}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={cn('px-2 py-0.5 rounded-md border text-[10px] font-bold', spaceMeta.badgeClass)}>
              {spaceMeta.label}
            </span>
            {task.taskCategory === 'maintenance' && (
              <span className="px-2 py-0.5 rounded-md bg-warning-soft border border-warning-border text-warning-text text-[10px] font-bold inline-flex items-center gap-0.5">
                <Wrench className="size-2.5" />
                صيانة
              </span>
            )}
            {linkedPlan && (
              <span className="px-2 py-0.5 rounded-md bg-space-soft border border-space-border text-space-text text-[10px] font-bold inline-flex items-center gap-0.5 max-w-[140px]">
                <Target className="size-2.5 shrink-0" />
                <span className="truncate">{linkedPlan.title}</span>
              </span>
            )}
            {isOverdue && (
              <span className="px-2 py-0.5 rounded-md bg-warning-soft border border-warning-border text-warning-text text-[10px] font-bold">
                مؤجلة من {task.dueDate}
              </span>
            )}
          </div>
        </div>

        {/* 1-Click Actions */}
        <div className="flex items-center gap-1 shrink-0">
          {!done && (
            <button
              type="button"
              onClick={() => void handleToggleToday(task)}
              title={inToday ? 'إزالة من اليوم' : 'أضف ليومي'}
              className={cn(
                'min-h-9 min-w-9 px-2 sm:px-2.5 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors',
                inToday
                  ? 'bg-success-soft border-success-border text-success-text'
                  : 'bg-bg-subtle border-border-default text-text-secondary hover:text-text-primary'
              )}
            >
              {inToday ? <CalendarCheck2 className="size-3.5" /> : <CalendarPlus className="size-3.5" />}
              <span className="hidden sm:inline">{inToday ? 'في يومي' : 'أضف ليومي'}</span>
            </button>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="خيارات المهمة"
                className="size-9 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-subtle flex items-center justify-center cursor-pointer"
              >
                <MoreVertical className="size-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="font-['Tajawal']">
              <DropdownMenuItem onClick={() => openEdit(task)}>
                <Edit3 className="size-4" />
                <span>تعديل المهمة</span>
              </DropdownMenuItem>
              <DropdownMenuItem destructive onClick={() => setDeleteTarget(task)}>
                <Trash2 className="size-4" />
                <span>حذف</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    );
  };

  return (
    <SpaceShell
      backTo="/spaces"
      icon={
        <div className="size-9 rounded-xl bg-space-soft text-space-text flex items-center justify-center">
          <ListChecks className="size-5" />
        </div>
      }
      title="كل المهام"
      subtitle="إضافة وتعديل مباشر لكل مهامك عبر كل المساحات — أي تغيير يسمّع في مساحته فوراً"
    >
      <div className="space-y-5 pb-32 md:pb-20 text-right font-['Tajawal']">
        {urlQuery && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-space-border bg-space-soft/60 px-3.5 py-2 text-xs font-bold text-space-text">
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <Search className="size-3.5 shrink-0" />
              <span className="truncate">نتائج البحث: «{urlQuery}»</span>
            </span>
            <button
              type="button"
              onClick={() =>
                setSearchParams(
                  (curr) => {
                    const next = new URLSearchParams(curr);
                    next.delete('q');
                    return next;
                  },
                  { replace: true }
                )
              }
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] hover:bg-space-soft cursor-pointer shrink-0"
            >
              <X className="size-3.5" />
              <span>مسح</span>
            </button>
          </div>
        )}

        {/* Inline Quick-Add Bar (Zero Modals!) */}
        <form
          onSubmit={handleQuickAdd}
          className="rounded-3xl border border-border-default bg-bg-surface p-3.5 sm:p-4 shadow-[var(--shadow-card)] space-y-2.5"
        >
          <div className="flex items-center gap-2">
            <div className="flex-1 flex items-center gap-2 min-h-11 px-3 rounded-xl bg-bg-subtle border border-border-default focus-within:border-space-primary">
              <Plus className="size-4 text-space-text shrink-0" />
              <input
                ref={quickInputRef}
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="أضف مهمة سريعة لأي مساحة…"
                className="w-full bg-transparent text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
              />
            </div>
            <motion.button
              type="submit"
              whileTap={{ scale: 0.96 }}
              className="min-h-11 px-4 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black shrink-0 cursor-pointer"
            >
              إضافة
            </motion.button>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5">
            {SPACE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setQuickSpace(opt.id);
                  if (opt.id !== 'home') setQuickMaintenance(false);
                }}
                className={cn(
                  'snap-start shrink-0 min-h-8 px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors',
                  quickSpace === opt.id
                    ? opt.badgeClass
                    : 'bg-bg-subtle border-transparent text-text-muted hover:text-text-primary'
                )}
              >
                {opt.label}
              </button>
            ))}

            {quickSpace === 'home' && (
              <button
                type="button"
                onClick={() => setQuickMaintenance((v) => !v)}
                className={cn(
                  'snap-start shrink-0 min-h-8 px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer',
                  quickMaintenance
                    ? 'bg-warning-soft border-warning-border text-warning-text'
                    : 'bg-bg-subtle border-border-default text-text-muted'
                )}
              >
                <Wrench className="size-3" />
                <span>صيانة</span>
              </button>
            )}

            <div className="snap-start shrink-0 min-w-[126px] max-w-[170px]">
              <FormSelectPicker
                title="ربط بخطة"
                ariaLabel="ربط المهمة بخطة"
                value={quickPlanId}
                onChange={setQuickPlanId}
                emptyLabel="بدون ربط بخطة"
                placeholder="ربط بخطة"
                options={plans
                  .filter((p) => p.status !== 'completed')
                  .map((p) => ({ value: p.id, label: p.title }))}
                className={cn(
                  'min-h-8 h-8 rounded-lg px-2.5 text-[11px]',
                  quickPlanId && 'border-space-border bg-space-soft text-space-text'
                )}
              />
            </div>
          </div>
        </form>

        {/* Mobile Active Filter Chip (shown only when filtered) */}
        {(spaceFilter !== 'all' || showRecurring || showCompleted) && (
          <div className="flex md:hidden items-center gap-2">
            <div className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-space-border bg-space-soft ps-3 pe-1.5 text-xs font-bold text-space-text">
              <button
                type="button"
                onClick={() => setFilterSheetOpen(true)}
                className="inline-flex items-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal className="size-3.5 shrink-0" />
                <span>
                  {[
                    spaceFilter !== 'all' ? SPACE_MAP[spaceFilter]?.label : null,
                    showRecurring ? 'شامل الروتين' : null,
                    showCompleted ? 'شامل المكتملة' : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </button>
              <button
                type="button"
                aria-label="مسح التصفية"
                onClick={() => {
                  setSpaceFilter('all');
                  setShowRecurring(false);
                  setShowCompleted(false);
                }}
                className="grid size-6 place-items-center rounded-full hover:bg-bg-surface/60 cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Filter Bar + Recurring Toggle (Desktop only — mobile uses re-tap on bottom tab) */}
        <div className="hidden md:flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5 max-w-full">
            <button
              type="button"
              onClick={() => setSpaceFilter('all')}
              className={cn(
                'snap-start shrink-0 min-h-9 px-3 rounded-xl border text-xs font-bold cursor-pointer',
                spaceFilter === 'all'
                  ? 'bg-bg-surface border-border-strong text-text-primary shadow-xs'
                  : 'bg-bg-subtle/70 border-transparent text-text-muted hover:text-text-primary'
              )}
            >
              الكل
            </button>
            {SPACE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSpaceFilter(opt.id)}
                className={cn(
                  'snap-start shrink-0 min-h-9 px-3 rounded-xl border text-xs font-bold cursor-pointer',
                  spaceFilter === opt.id
                    ? opt.badgeClass
                    : 'bg-bg-subtle/70 border-transparent text-text-muted hover:text-text-primary'
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {recurringCount > 0 && (
            <button
              type="button"
              onClick={() => setShowRecurring((v) => !v)}
              className={cn(
                'min-h-9 px-3 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors',
                showRecurring
                  ? 'bg-space-soft border-space-border text-space-text'
                  : 'bg-bg-surface border-border-default text-text-muted hover:text-text-primary'
              )}
            >
              <Repeat className="size-3.5" />
              <span>
                {showRecurring ? `إخفاء الروتين (${recurringCount})` : `الروتين المتكرر مخفي (${recurringCount})`}
              </span>
            </button>
          )}
        </div>

        {/* Task Lists */}
        {loading ? (
          <div className="h-40 rounded-3xl bg-bg-subtle animate-pulse" />
        ) : todayOrSoon.length === 0 && otherOpen.length === 0 && completedTasks.length === 0 ? (
          <div className="rounded-3xl border border-border-default bg-bg-surface p-8 text-center space-y-2 shadow-[var(--shadow-card)]">
            <h3 className="text-sm font-black text-text-primary">قائمة المهام صافية الآن</h3>
            <p className="text-xs text-text-muted max-w-md mx-auto">
              خذ نفساً عميقاً، أو اكتب أول مهمة تخطر ببالك في الشريط بالأعلى.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {todayOrSoon.length > 0 && (
              <section className="space-y-2">
                <h2 className="text-xs font-black text-text-secondary px-1">
                  اليوم وقريباً ({todayOrSoon.length})
                </h2>
                <div className="rounded-3xl border border-border-default bg-bg-surface shadow-[var(--shadow-card)] overflow-hidden">
                  {todayOrSoon.map(renderTaskRow)}
                </div>
              </section>
            )}

            {otherOpen.length > 0 && (
              <section className="space-y-2">
                <h2 className="text-xs font-black text-text-secondary px-1">
                  باقي المهام ({otherOpen.length})
                </h2>
                <div className="rounded-3xl border border-border-default bg-bg-surface shadow-[var(--shadow-card)] overflow-hidden">
                  {otherOpen.map(renderTaskRow)}
                </div>
              </section>
            )}

            {completedTasks.length > 0 && (
              <section className="space-y-2">
                <button
                  type="button"
                  onClick={() => setShowCompleted((v) => !v)}
                  className="min-h-9 inline-flex items-center gap-1.5 text-xs font-bold text-text-muted hover:text-text-primary cursor-pointer px-1"
                >
                  <span>المكتملة مؤخراً ({completedTasks.length})</span>
                  <ChevronDown className={cn('size-3.5 transition-transform', showCompleted && 'rotate-180')} />
                </button>
                <AnimatePresence initial={false}>
                  {showCompleted && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden rounded-3xl border border-border-default bg-bg-surface/80"
                    >
                      {completedTasks.map(renderTaskRow)}
                    </motion.div>
                  )}
                </AnimatePresence>
              </section>
            )}
          </div>
        )}

        {/* Edit Task ResponsiveOverlay (Playbook Patterns 05, 06, 07, 08) */}
        <ResponsiveOverlay
          open={Boolean(editingTask)}
          onOpenChange={(open) => {
            if (!open) requestCloseEdit();
          }}
          kind="form"
          title="تعديل المهمة"
          footer={
            <div className="flex items-center justify-end gap-2 w-full">
              <button
                type="button"
                onClick={requestCloseEdit}
                className="min-h-11 px-4 rounded-xl text-xs font-bold text-text-muted hover:bg-bg-subtle cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                form="master-task-edit-form"
                className="min-h-11 px-5 rounded-xl bg-space-primary text-space-primary-fg text-xs font-black cursor-pointer"
              >
                حفظ
              </button>
            </div>
          }
        >
          <form id="master-task-edit-form" onSubmit={handleSaveEdit} className="flex flex-col gap-4 [&>*]:shrink-0 font-['Tajawal']">
            <div>
              <label className="block text-xs font-bold text-text-secondary mb-1.5">العنوان</label>
              <input
                type="text"
                autoFocus={false}
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full min-h-11 px-3.5 rounded-xl bg-bg-subtle border border-border-default text-sm text-text-primary focus:outline-none focus:border-space-primary"
              />
            </div>

            <FormFocusSection
              title="المساحة والتاريخ"
              icon={<Calendar />}
              open={editFocus.isOpen('details')}
              onOpen={() => editFocus.openSection('details')}
              onDone={editFocus.closeSection}
              summary={
                <>
                  <FormSummaryPill>{SPACE_MAP[editSpace]?.label ?? editSpace}</FormSummaryPill>
                  {editDueDate && <FormSummaryPill tone="primary">{editDueDate}</FormSummaryPill>}
                  {editSpace === 'home' && editMaint && (
                    <FormSummaryPill tone="warning">صيانة</FormSummaryPill>
                  )}
                </>
              }
            >
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-text-secondary">المساحة</label>
                <FormSelectPicker
                  title="اختر المساحة"
                  value={editSpace}
                  onChange={(val) => {
                    const next = val as LifeSpaceId;
                    setEditSpace(next);
                    if (next !== 'home') setEditMaint(false);
                  }}
                  options={SPACE_OPTIONS.map((opt) => ({ value: opt.id, label: opt.label }))}
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-text-secondary">التاريخ</label>
                <DatePicker
                  value={editDueDate || null}
                  onChange={(iso) => setEditDueDate(iso || '')}
                  presetContext="schedule"
                  placeholder="اختر تاريخاً…"
                />
              </div>

              {editSpace === 'home' && (
                <label className="flex items-center gap-2 text-xs font-bold text-text-secondary cursor-pointer min-h-10 rounded-xl border border-border-default bg-bg-subtle px-3">
                  <input
                    type="checkbox"
                    checked={editMaint}
                    onChange={(e) => setEditMaint(e.target.checked)}
                    className="size-4 accent-amber-500"
                  />
                  <span>تصنيف كمهمة صيانة منزلية</span>
                </label>
              )}
            </FormFocusSection>

            {(Boolean(editPlanId) || editFocus.activeSection === 'plan') && (
              <FormFocusSection
                title="ربط بخطة"
                icon={<Target />}
                open={editFocus.isOpen('plan')}
                onOpen={() => editFocus.openSection('plan')}
                onDone={editFocus.closeSection}
                onClear={() => setEditPlanId('')}
                isEmptyOptional={!editPlanId}
                summary={
                  editPlanId ? (
                    <FormSummaryPill tone="primary">
                      {planMap.get(editPlanId)?.title ?? 'خطة مرتبطة'}
                    </FormSummaryPill>
                  ) : undefined
                }
              >
                <FormSelectPicker
                  title="ربط بخطة"
                  value={editPlanId}
                  onChange={setEditPlanId}
                  emptyLabel="بدون ربط"
                  options={plans.map((p) => ({ value: p.id, label: p.title }))}
                />
              </FormFocusSection>
            )}

            <FormSectionLauncher
              items={
                Boolean(editPlanId) || editFocus.activeSection === 'plan'
                  ? []
                  : [{ key: 'plan', label: 'ربط بخطة', icon: <Target />, onClick: () => editFocus.openSection('plan') }]
              }
            />
          </form>
        </ResponsiveOverlay>

        <ResponsiveOverlay
          open={filterSheetOpen}
          onOpenChange={setFilterSheetOpen}
          kind="details"
          title="تصفية المهام"
          icon={
            <div className="size-9 rounded-xl bg-space-soft text-space-text flex items-center justify-center shrink-0">
              <SlidersHorizontal className="size-4" />
            </div>
          }
          desktopClassName="max-w-md"
          footer={
            <div className="flex items-center justify-between gap-2 w-full">
              <button
                type="button"
                onClick={() => {
                  setSpaceFilter('all');
                  setShowRecurring(false);
                  setShowCompleted(false);
                  setFilterSheetOpen(false);
                }}
                className="min-h-11 px-4 rounded-xl text-xs font-bold text-text-muted hover:text-text-primary cursor-pointer"
              >
                إعادة ضبط
              </button>
              <button
                type="button"
                onClick={() => setFilterSheetOpen(false)}
                className="min-h-11 px-5 rounded-xl bg-space-primary text-space-primary-fg text-xs font-black cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          }
        >
          <div className="space-y-4 font-['Tajawal']">
            <div className="space-y-2">
              <span className="text-xs font-bold text-text-secondary block">المساحة</span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSpaceFilter('all');
                    setFilterSheetOpen(false);
                  }}
                  className={cn(
                    'min-h-10 px-3.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors',
                    spaceFilter === 'all'
                      ? 'bg-space-soft border-space-border text-space-text'
                      : 'bg-bg-subtle border-border-default text-text-muted hover:text-text-primary'
                  )}
                >
                  الكل
                </button>
                {SPACE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSpaceFilter(opt.id);
                      setFilterSheetOpen(false);
                    }}
                    className={cn(
                      'min-h-10 px-3.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors',
                      spaceFilter === opt.id
                        ? opt.badgeClass
                        : 'bg-bg-subtle border-border-default text-text-muted hover:text-text-primary'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                aria-pressed={showRecurring}
                onClick={() => setShowRecurring((v) => !v)}
                className={cn(
                  'flex min-h-11 w-full items-center justify-between rounded-2xl border px-4 text-xs font-bold cursor-pointer transition-colors',
                  showRecurring
                    ? 'border-space-border bg-space-soft text-space-text'
                    : 'border-border-default bg-bg-subtle text-text-secondary'
                )}
              >
                <span>إظهار الروتين المتكرر ({recurringCount})</span>
                <Repeat className="size-4 shrink-0" />
              </button>

              <button
                type="button"
                aria-pressed={showCompleted}
                onClick={() => setShowCompleted((v) => !v)}
                className={cn(
                  'flex min-h-11 w-full items-center justify-between rounded-2xl border px-4 text-xs font-bold cursor-pointer transition-colors',
                  showCompleted
                    ? 'border-success-border bg-success-soft text-success-text'
                    : 'border-border-default bg-bg-subtle text-text-secondary'
                )}
              >
                <span>إظهار المهام المكتملة ({completedTasks.length})</span>
                <Check className="size-4 shrink-0" />
              </button>
            </div>
          </div>
        </ResponsiveOverlay>

        <ConfirmOverlay
          open={discardEditOpen}
          tone="warning"
          title="تجاهل التعديلات غير المحفوظة؟"
          description="لديك تغييرات لم تُحفظ بعد في هذه المهمة."
          confirmLabel="تجاهل"
          cancelLabel="متابعة التعديل"
          onConfirm={forceCloseEdit}
          onCancel={() => setDiscardEditOpen(false)}
        />

        <ConfirmOverlay
          open={Boolean(deleteTarget)}
          title={`حذف «${deleteTarget?.title ?? ''}»؟`}
          description="ستُحذف المهمة من جميع المساحات المرتبطة بها."
          confirmLabel="حذف"
          cancelLabel="تراجع"
          onConfirm={() => {
            if (!deleteTarget) return;
            void deleteTask(deleteTarget.id).then(() => {
              setDeleteTarget(null);
              toast.success('تم حذف المهمة');
            });
          }}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    </SpaceShell>
  );
};
