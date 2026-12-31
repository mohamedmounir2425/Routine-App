import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { liveQuery } from 'dexie';
import { AnimatePresence, motion } from 'framer-motion';
import NumberFlow from '@number-flow/react';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Calendar,
  CalendarCheck2,
  CalendarPlus,
  Check,
  ChevronDown,
  Edit3,
  Layers,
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
import type { DayPlan, GoalHealthStatus, GoalPlan, LifeSpaceId, LifeTask } from '../../../types';
import { deleteTask, saveTask, toggleTaskCompletion } from '../../../db/taskQueries';
import { calculatePlanProgress } from '../../../db/goalPlanQueries';
import { computePlanHealthStatus } from '../../../db/goalCrossSpaceBridge';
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
import { PLAN_CATEGORY_THEME } from '../planCategoryTheme';
import { PlanCategoryIcon } from '../components/PlanCategoryIcon';
import { GoalHealthBadge } from '../components/GoalHealthBadge';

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
  const navigate = useNavigate();
  const todayStr = useMemo(() => getLocalDateString(), []);
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQuery = (searchParams.get('q') ?? '').trim();
  const quickInputRef = useRef<HTMLInputElement>(null);

  const [tasks, setTasks] = useState<LifeTask[]>([]);
  const [plans, setPlans] = useState<GoalPlan[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, number>>({});
  const [healthMap, setHealthMap] = useState<Record<string, GoalHealthStatus | null>>({});
  const [dayPlan, setDayPlan] = useState<DayPlan | undefined>(undefined);
  const [loading, setLoading] = useState(true);

  // Scope defaults to Goal Actions ONLY (executive, zero clutter)
  const [scopeMode, setScopeMode] = useState<'goals' | 'all'>('goals');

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
  const [showRecurring, setShowRecurring] = useState(false);
  const [showCompleted, setShowCompleted] = useState(false);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  // Quick-Add Bar State
  const [quickTitle, setQuickTitle] = useState('');
  const [quickSpace, setQuickSpace] = useState<LifeSpaceId>('plans');
  const [quickPlanId, setQuickPlanId] = useState<string>('');
  const [quickMaintenance, setQuickMaintenance] = useState(false);
  const hasAutoSelectedPlanRef = useRef(false);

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
      const [allTasks, allPlans, _targets, _milestones, dp] = await Promise.all([
        db.tasks.toArray(),
        db.plans.toArray(),
        db.goalTargets.toArray(),
        db.planMilestones.toArray(),
        getDayPlan(todayStr),
      ]);
      void _targets;
      void _milestones;

      const pMap: Record<string, number> = {};
      const hMap: Record<string, GoalHealthStatus | null> = {};
      await Promise.all(
        allPlans.map(async (p) => {
          const prog = await calculatePlanProgress(p.id);
          pMap[p.id] = prog;
          hMap[p.id] = computePlanHealthStatus(p, prog, todayStr);
        })
      );

      return { allTasks, allPlans, pMap, hMap, dp };
    }).subscribe({
      next: ({ allTasks, allPlans, pMap, hMap, dp }) => {
        setTasks(allTasks);
        setPlans(allPlans);
        setProgressMap(pMap);
        setHealthMap(hMap);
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

  // Auto-select first active quarter goal in quick-add when in goals mode
  useEffect(() => {
    if (hasAutoSelectedPlanRef.current || plans.length === 0) return;
    if (scopeMode !== 'goals') return;
    const firstActive = plans
      .filter((p) => p.status === 'active' && !p.isArchived && p.horizon !== 'year' && p.horizon !== 'ambition')
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
      ?? plans.find((p) => p.status === 'active' && !p.isArchived);
    if (firstActive) {
      setQuickPlanId(firstActive.id);
      hasAutoSelectedPlanRef.current = true;
    }
  }, [plans, scopeMode]);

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

  const isGoalTask = (t: LifeTask) => Boolean(t.planId) || t.spaceId === 'plans';

  const openGoalTasksCount = useMemo(
    () => tasks.filter((t) => !t.isRecurring && !isDone(t) && isGoalTask(t)).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tasks, todayStr]
  );

  const openAllTasksCount = useMemo(
    () => tasks.filter((t) => !t.isRecurring && !isDone(t)).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tasks, todayStr]
  );

  const recurringCount = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.isRecurring &&
          (scopeMode === 'all' || isGoalTask(t)) &&
          (spaceFilter === 'all' || t.spaceId === spaceFilter)
      ).length,
    [tasks, scopeMode, spaceFilter]
  );

  const visibleTasks = useMemo(() => {
    const q = urlQuery.toLocaleLowerCase('ar');
    return tasks.filter((t) => {
      if (scopeMode === 'goals' && !isGoalTask(t)) return false;
      if (spaceFilter !== 'all' && t.spaceId !== spaceFilter) return false;
      if (!showRecurring && t.isRecurring) return false;
      if (!q) return true;
      const linkedTitle = t.planId ? (planMap.get(t.planId)?.title ?? '') : '';
      return `${t.title} ${linkedTitle}`.toLocaleLowerCase('ar').includes(q);
    });
  }, [tasks, scopeMode, spaceFilter, showRecurring, urlQuery, planMap]);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleTasks, todayStr]);

  // Grouped open tasks by Goal for scopeMode === 'goals'
  const goalGroups = useMemo(() => {
    const openTasks = visibleTasks.filter((t) => !isDone(t));
    const byPlan = new Map<string, LifeTask[]>();
    const unlinked: LifeTask[] = [];

    for (const t of openTasks) {
      if (t.planId && planMap.has(t.planId)) {
        const list = byPlan.get(t.planId) ?? [];
        list.push(t);
        byPlan.set(t.planId, list);
      } else {
        unlinked.push(t);
      }
    }

    const sortedPlanIds = Array.from(byPlan.keys()).sort((a, b) => {
      const pa = planMap.get(a)!;
      const pb = planMap.get(b)!;
      const rank = (p: GoalPlan) => (p.status === 'active' ? 0 : p.status === 'paused' ? 1 : 2);
      const rDiff = rank(pa) - rank(pb);
      if (rDiff !== 0) return rDiff;
      return pb.updatedAt.localeCompare(pa.updatedAt);
    });

    const groups = sortedPlanIds.map((planId) => ({
      plan: planMap.get(planId)!,
      tasks: (byPlan.get(planId) ?? []).sort((a, b) =>
        (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99')
      ),
    }));

    return { groups, unlinked };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleTasks, planMap, todayStr]);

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
    toast.success(
      quickPlanId && planMap.get(quickPlanId)
        ? `أُضيفت إلى هدف «${planMap.get(quickPlanId)!.title}»`
        : `أُضيفت إلى ${SPACE_MAP[quickSpace].label}`
    );
  };

  const handleFocusAddForGoal = (planId: string) => {
    setQuickPlanId(planId);
    hasAutoSelectedPlanRef.current = true;
    requestAnimationFrame(() => {
      quickInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      quickInputRef.current?.focus();
    });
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

  const renderTaskRow = (task: LifeTask, hidePlanBadge = false) => {
    const done = isDone(task);
    const spaceMeta = SPACE_MAP[task.spaceId] ?? SPACE_OPTIONS[0];
    const linkedPlan = task.planId ? planMap.get(task.planId) : undefined;
    const inToday = isItemSelectedForDay(dayPlan, buildTaskRefKey(task.id));
    const isOverdue = !done && Boolean(task.dueDate && task.dueDate < todayStr);

    return (
      <div
        key={task.id}
        className="flex items-center gap-2.5 px-3 py-2.5 sm:px-4 border-b border-[var(--pl-border)] last:border-b-0 hover:bg-[var(--pl-bg-surface-hover)]/50 transition-colors"
      >
        <button
          type="button"
          onClick={() => void handleToggleDone(task)}
          aria-label={done ? 'إعادة فتح المهمة' : 'إتمام المهمة'}
          className="min-w-11 min-h-11 -m-1.5 flex items-center justify-center shrink-0 cursor-pointer"
        >
          <span
            className={cn(
              'size-5.5 rounded-full border-2 flex items-center justify-center transition-all',
              done
                ? 'bg-[var(--pl-on-track)] border-[var(--pl-on-track)] text-white scale-95'
                : 'border-[var(--pl-border-strong)] hover:border-[var(--pl-accent)]'
            )}
          >
            {done && <Check className="size-3.5 stroke-[3]" />}
          </span>
        </button>

        <div className="min-w-0 flex-1 space-y-1">
          <div className={cn('text-sm font-bold text-[var(--pl-text-primary)] leading-snug break-words', done && 'line-through text-[var(--pl-text-muted)]')}>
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
            {!hidePlanBadge && linkedPlan && (
              <span className="px-2 py-0.5 rounded-md bg-[var(--pl-accent-soft)] border border-[var(--pl-accent-border)] text-[var(--pl-accent)] text-[10px] font-bold inline-flex items-center gap-0.5 max-w-[160px]">
                <Target className="size-2.5 shrink-0" />
                <span className="truncate">{linkedPlan.title}</span>
              </span>
            )}
            {task.dueDate && !isOverdue && !done && (
              <span className="px-2 py-0.5 rounded-md bg-[var(--pl-bg-subtle)] text-[var(--pl-text-muted)] text-[10px] font-mono tabular-nums font-bold">
                {task.dueDate === todayStr ? 'اليوم' : task.dueDate}
              </span>
            )}
            {isOverdue && (
              <span className="px-2 py-0.5 rounded-md bg-warning-soft border border-warning-border text-warning-text text-[10px] font-bold">
                مؤجلة من {task.dueDate}
              </span>
            )}
          </div>
        </div>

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
                  : 'bg-[var(--pl-bg-subtle)] border-[var(--pl-border)] text-[var(--pl-text-secondary)] hover:text-[var(--pl-text-primary)]'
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
                className="size-9 rounded-xl text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)] hover:bg-[var(--pl-bg-subtle)] flex items-center justify-center cursor-pointer"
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
    <div dir="rtl" className="space-y-5 pb-20 text-right font-['Tajawal']">
      {/* Top Scope Toggle: Goal Actions (default) vs All App Tasks */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          role="tablist"
          aria-label="نطاق المهام"
          className="inline-flex items-center p-1 rounded-xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={scopeMode === 'goals'}
            onClick={() => setScopeMode('goals')}
            className={cn(
              'h-8.5 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
              scopeMode === 'goals'
                ? 'bg-[var(--pl-accent-soft)] text-[var(--pl-accent)] border border-[var(--pl-accent-border)]'
                : 'text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)] border border-transparent'
            )}
          >
            <Target className="size-3.5" />
            <span>مهام الأهداف</span>
            <span className="font-mono tabular-nums text-[11px] opacity-80">({openGoalTasksCount})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={scopeMode === 'all'}
            onClick={() => setScopeMode('all')}
            className={cn(
              'h-8.5 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
              scopeMode === 'all'
                ? 'bg-[var(--pl-accent-soft)] text-[var(--pl-accent)] border border-[var(--pl-accent-border)]'
                : 'text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)] border border-transparent'
            )}
          >
            <Layers className="size-3.5" />
            <span>كل مهام التطبيق</span>
            <span className="font-mono tabular-nums text-[11px] opacity-80">({openAllTasksCount})</span>
          </button>
        </div>

        <p className="text-[11px] font-medium text-[var(--pl-text-muted)] m-0 hidden sm:block">
          {scopeMode === 'goals'
            ? 'المهام المرتبطة بأهدافك مجمّعة حسب الهدف — مع الحفاظ على شارة المساحة الأصلية.'
            : 'عرض شامل لكل المهام المفتوحة عبر جميع المساحات.'}
        </p>
      </div>

      {urlQuery && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--pl-accent-border)] bg-[var(--pl-accent-soft)] px-3.5 py-2 text-xs font-bold text-[var(--pl-accent)]">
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
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] hover:bg-bg-surface/40 cursor-pointer shrink-0"
          >
            <X className="size-3.5" />
            <span>مسح</span>
          </button>
        </div>
      )}

      {/* Inline Quick-Add Bar */}
      <form
        onSubmit={handleQuickAdd}
        className="rounded-3xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] p-3.5 sm:p-4 shadow-[var(--pl-shadow-card)] space-y-2.5"
      >
        <div className="flex items-center gap-2">
          <div className="flex-1 flex items-center gap-2 min-h-11 px-3 rounded-xl bg-[var(--pl-bg-subtle)] border border-[var(--pl-border)] focus-within:border-[var(--pl-accent)]">
            <Plus className="size-4 text-[var(--pl-accent)] shrink-0" />
            <input
              ref={quickInputRef}
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder={
                quickPlanId && planMap.get(quickPlanId)
                  ? `أضف مهمة لهدف «${planMap.get(quickPlanId)!.title}»…`
                  : 'أضف مهمة سريعة لأي مساحة أو هدف…'
              }
              className="w-full bg-transparent text-sm text-[var(--pl-text-primary)] placeholder:text-[var(--pl-text-muted)] focus:outline-none"
            />
          </div>
          <motion.button
            type="submit"
            whileTap={{ scale: 0.96 }}
            className="min-h-11 px-4 rounded-xl bg-[var(--pl-accent)] hover:bg-[var(--pl-accent-hover)] text-[var(--pl-accent-fg)] text-xs font-black shrink-0 cursor-pointer"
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
                  : 'bg-[var(--pl-bg-subtle)] border-transparent text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)]'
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
                  : 'bg-[var(--pl-bg-subtle)] border-[var(--pl-border)] text-[var(--pl-text-muted)]'
              )}
            >
              <Wrench className="size-3" />
              <span>صيانة</span>
            </button>
          )}

          <div className="snap-start shrink-0 min-w-[140px] max-w-[200px]">
            <FormSelectPicker
              title="ربط بهدف"
              ariaLabel="ربط المهمة بهدف"
              value={quickPlanId}
              onChange={(val) => {
                setQuickPlanId(val);
                hasAutoSelectedPlanRef.current = true;
              }}
              emptyLabel="بدون ربط بهدف"
              placeholder="ربط بهدف"
              options={plans
                .filter((p) => p.status !== 'completed' && !p.isArchived)
                .map((p) => ({ value: p.id, label: p.title }))}
              className={cn(
                'min-h-8 h-8 rounded-lg px-2.5 text-[11px]',
                quickPlanId && 'border-[var(--pl-accent-border)] bg-[var(--pl-accent-soft)] text-[var(--pl-accent)]'
              )}
            />
          </div>
        </div>
      </form>

      {/* Mobile Active Filter Chip */}
      {(spaceFilter !== 'all' || showRecurring || showCompleted) && (
        <div className="flex md:hidden items-center gap-2">
          <div className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--pl-accent-border)] bg-[var(--pl-accent-soft)] ps-3 pe-1.5 text-xs font-bold text-[var(--pl-accent)]">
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

      {/* Desktop Space Filter Bar */}
      <div className="hidden md:flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5 max-w-full">
          <button
            type="button"
            onClick={() => setSpaceFilter('all')}
            className={cn(
              'snap-start shrink-0 min-h-9 px-3 rounded-xl border text-xs font-bold cursor-pointer',
              spaceFilter === 'all'
                ? 'bg-[var(--pl-bg-surface)] border-[var(--pl-border-strong)] text-[var(--pl-text-primary)] shadow-xs'
                : 'bg-[var(--pl-bg-subtle)] border-transparent text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)]'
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
                  : 'bg-[var(--pl-bg-subtle)] border-transparent text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)]'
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
                ? 'bg-[var(--pl-accent-soft)] border-[var(--pl-accent-border)] text-[var(--pl-accent)]'
                : 'bg-[var(--pl-bg-surface)] border-[var(--pl-border)] text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)]'
            )}
          >
            <Repeat className="size-3.5" />
            <span>
              {showRecurring ? `إخفاء الروتين (${recurringCount})` : `الروتين مخفي (${recurringCount})`}
            </span>
          </button>
        )}
      </div>

      {/* Content */}
      {loading ? (
        <div className="h-44 rounded-3xl bg-bg-subtle animate-pulse" />
      ) : scopeMode === 'goals' ? (
        goalGroups.groups.length === 0 && goalGroups.unlinked.length === 0 && completedTasks.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[var(--pl-border-strong)] bg-[var(--pl-bg-surface)] p-8 text-center space-y-2.5">
            <h3 className="text-sm font-black text-[var(--pl-text-primary)] m-0">لا توجد مهام مرتبطة بأهداف حالياً</h3>
            <p className="text-xs text-[var(--pl-text-muted)] max-w-md mx-auto m-0">
              اكتب أول خطوة تنفيذية في الشريط بالأعلى واربطها بأحد أهدافك لتتابعها هنا بهدوء.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {goalGroups.groups.map(({ plan, tasks: gTasks }) => {
              const catTheme = PLAN_CATEGORY_THEME[plan.category];
              const prog = progressMap[plan.id] ?? 0;
              const health = healthMap[plan.id] ?? null;

              return (
                <section
                  key={plan.id}
                  className="rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] shadow-[var(--pl-shadow-card)] overflow-hidden"
                >
                  <div className={cn('h-0.5 w-full', catTheme.topBar)} />
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[var(--pl-border)] bg-[var(--pl-bg-subtle)]/40">
                    <button
                      type="button"
                      onClick={() => navigate(`/plans/roadmap/${plan.id}`)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-right cursor-pointer"
                    >
                      <span className={cn('size-8 rounded-lg flex items-center justify-center shrink-0', catTheme.iconBg)}>
                        <PlanCategoryIcon category={plan.category} className="size-4" />
                      </span>
                      <div className="min-w-0 flex flex-wrap items-center gap-2">
                        <h2 className="text-xs sm:text-sm font-black text-[var(--pl-text-primary)] truncate m-0">
                          {plan.title}
                        </h2>
                        <GoalHealthBadge status={health} compact />
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <NumberFlow
                        value={prog}
                        suffix="%"
                        locales="en-US"
                        className="font-mono tabular-nums text-xs font-black text-[var(--pl-text-secondary)]"
                      />
                      <span className="rounded-md bg-[var(--pl-bg-surface)] border border-[var(--pl-border)] px-2 py-0.5 text-[10.5px] font-mono font-bold text-[var(--pl-text-muted)]">
                        {gTasks.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleFocusAddForGoal(plan.id)}
                        className="h-7.5 px-2.5 rounded-lg border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] hover:border-[var(--pl-accent-border)] text-[11px] font-bold text-[var(--pl-accent)] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="size-3" />
                        <span>مهمة</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`فتح هدف ${plan.title}`}
                        onClick={() => navigate(`/plans/roadmap/${plan.id}`)}
                        className="grid size-7.5 place-items-center rounded-lg text-[var(--pl-text-muted)] hover:text-[var(--pl-accent)] hover:bg-[var(--pl-bg-surface)] cursor-pointer"
                      >
                        <ArrowLeft className="size-3.5" />
                      </button>
                    </div>
                  </div>

                  <div>{gTasks.map((t) => renderTaskRow(t, true))}</div>
                </section>
              );
            })}

            {goalGroups.unlinked.length > 0 && (
              <section className="space-y-2">
                <h2 className="text-xs font-black text-[var(--pl-text-secondary)] px-1 m-0">
                  مهام خطط غير مرتبطة بهدف ({goalGroups.unlinked.length})
                </h2>
                <div className="rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] shadow-[var(--pl-shadow-card)] overflow-hidden">
                  {goalGroups.unlinked.map((t) => renderTaskRow(t, false))}
                </div>
              </section>
            )}

            {completedTasks.length > 0 && (
              <section className="space-y-2">
                <button
                  type="button"
                  onClick={() => setShowCompleted((v) => !v)}
                  className="min-h-9 inline-flex items-center gap-1.5 text-xs font-bold text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)] cursor-pointer px-1"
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
                      className="overflow-hidden rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)]/80"
                    >
                      {completedTasks.map((t) => renderTaskRow(t, false))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </section>
            )}
          </div>
        )
      ) : todayOrSoon.length === 0 && otherOpen.length === 0 && completedTasks.length === 0 ? (
        <div className="rounded-3xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] p-8 text-center space-y-2 shadow-[var(--pl-shadow-card)]">
          <h3 className="text-sm font-black text-[var(--pl-text-primary)] m-0">قائمة المهام صافية الآن</h3>
          <p className="text-xs text-[var(--pl-text-muted)] max-w-md mx-auto m-0">
            خذ نفساً عميقاً، أو اكتب أول مهمة تخطر ببالك في الشريط بالأعلى.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {todayOrSoon.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-xs font-black text-[var(--pl-text-secondary)] px-1 m-0">
                اليوم وقريباً ({todayOrSoon.length})
              </h2>
              <div className="rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] shadow-[var(--pl-shadow-card)] overflow-hidden">
                {todayOrSoon.map((t) => renderTaskRow(t, false))}
              </div>
            </section>
          )}

          {otherOpen.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-xs font-black text-[var(--pl-text-secondary)] px-1 m-0">
                باقي المهام ({otherOpen.length})
              </h2>
              <div className="rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] shadow-[var(--pl-shadow-card)] overflow-hidden">
                {otherOpen.map((t) => renderTaskRow(t, false))}
              </div>
            </section>
          )}

          {completedTasks.length > 0 && (
            <section className="space-y-2">
              <button
                type="button"
                onClick={() => setShowCompleted((v) => !v)}
                className="min-h-9 inline-flex items-center gap-1.5 text-xs font-bold text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)] cursor-pointer px-1"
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
                    className="overflow-hidden rounded-2xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)]/80"
                  >
                    {completedTasks.map((t) => renderTaskRow(t, false))}
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          )}
        </div>
      )}

      {/* Edit Task Overlay */}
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
              title="ربط بهدف"
              icon={<Target />}
              open={editFocus.isOpen('plan')}
              onOpen={() => editFocus.openSection('plan')}
              onDone={editFocus.closeSection}
              onClear={() => setEditPlanId('')}
              isEmptyOptional={!editPlanId}
              summary={
                editPlanId ? (
                  <FormSummaryPill tone="primary">
                    {planMap.get(editPlanId)?.title ?? 'هدف مرتبط'}
                  </FormSummaryPill>
                ) : undefined
              }
            >
              <FormSelectPicker
                title="ربط بهدف"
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
                : [{ key: 'plan', label: 'ربط بهدف', icon: <Target />, onClick: () => editFocus.openSection('plan') }]
            }
          />
        </form>
      </ResponsiveOverlay>

      {/* Mobile Filter Sheet */}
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
  );
};
