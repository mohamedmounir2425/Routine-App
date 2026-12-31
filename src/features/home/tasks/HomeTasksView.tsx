import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { App, Input, Popconfirm, Tooltip } from 'antd';
import { liveQuery } from 'dexie';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Plus,
  Pencil,
  Trash2,
  ListChecks,
  CheckCheck,
  CalendarPlus,
  Check,
  Clock,
  Calendar,
  Search,
  Share2,
  Users,
  Wrench,
  Repeat,
  ChevronDown,
  MoreVertical,
  Download,
} from 'lucide-react';
import { db } from '../../../db/database';
import type { LifeTask, HomeProject, DayPlan } from '../../../types';
import { saveTask, deleteTask, toggleTaskCompletion } from '../../../db/taskQueries';
import { useSharedHome } from '../sharing/SharedHomeContext';
import { SharedSectionGate, ReadOnlyBanner } from '../sharing/SharedSectionGate';
import { emitHomeCollabEvent } from '../sharing/homeRealtimeService';
import { useAuth } from '../../../context/AuthContext';
import { CURRENT_WORKSPACE } from '../../../db/workspaceScope';
import {
  getDayPlan,
  addItemToDayPlan,
  removeItemFromDayPlan,
  isItemSelectedForDay,
  buildTaskRefKey,
} from '../../../db/dayPlanQueries';
import { getLocalDateString } from '../../../utils/dateUtils';
import { HomeTaskModal } from './HomeTaskModal';
import { HomeMaintenanceModal } from '../maintenance/HomeMaintenanceModal';
import { HomeRoutineModal } from '../routines/HomeRoutineModal';
import { isShoppingTask, isMaintenanceTask, isHomeTaskDone } from '../homeTasks';
const ClickUpCalendar = lazy(() =>
  import('../../../components/calendar/ClickUpCalendar').then((m) => ({ default: m.ClickUpCalendar }))
);
import { ConfirmOverlay } from '../../../components/ui/ResponsiveOverlay';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../../components/ui/dropdown-menu';
import { cn } from '../../../lib/utils';

export function parseShoppingTitle(rawTitle: string) {
  const clean = rawTitle.replace(/^🛒\s*/, '').trim();
  const match = clean.match(/^(.*?)\s*·\s*(.+)$/);
  if (match) {
    return { name: match[1].trim(), quantity: match[2].trim() };
  }
  return { name: clean, quantity: '' };
}

type UnifiedTypeFilter = 'all' | 'general' | 'maintenance' | 'routine';
type RoutinePeriodFilter = 'all' | 'morning' | 'evening' | 'weekly';

const MAINTENANCE_PRESETS = [
  'تنظيف فلاتر التكييف وفحص التبريد',
  'فحص خراطيم وتصريف الغسالة والأحواض',
  'تفقد سخان المياه وصمامات الأمان',
  'فحص لوحة القواطع الكهربائية والإضاءات',
  'تنظيف مكثف الثلاجة وجوانات الأبواب',
  'تشحيم مفصلات الأبواب وتثبيت المقابض',
];

const DEFAULT_HOME_ROUTINES = [
  { id: 'h1', title: 'تهوية المنزل وفتح النوافذ صباحاً', time: '08:00' },
  { id: 'h2', title: 'ترتيب السرير ومكتب العمل', time: '08:30' },
  { id: 'h3', title: 'سقي النباتات وتفقد إضاءات المنزل', time: '09:00' },
  { id: 'h4', title: 'تنظيف المطبخ وتجهيز قهوة الصباح', time: '09:30' },
  { id: 'h5', title: 'مراجعة قائمة مشتريات واحتياجات البيت', time: '19:00' },
  { id: 'h6', title: 'إطفاء الشاشات والأجهزة قبل النوم', time: '22:30' },
];

function getTaskUnifiedType(task: LifeTask): 'general' | 'maintenance' | 'routine' {
  if (isMaintenanceTask(task)) return 'maintenance';
  if (task.isRecurring) return 'routine';
  return 'general';
}

function getRoutinePeriod(task: LifeTask): RoutinePeriodFilter {
  if (task.recurrenceRule === 'weekly') return 'weekly';
  if (task.scheduledTime) {
    const hour = Number(task.scheduledTime.split(':')[0]);
    if (Number.isFinite(hour) && hour >= 16) return 'evening';
  }
  return 'morning';
}

export function HomeTasksView({ shopping = false }: { shopping?: boolean }) {
  const { message } = App.useApp();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentUserId = CURRENT_WORKSPACE.startsWith('user:') ? CURRENT_WORKSPACE.slice(5) : null;

  const {
    activeSharedOwnerId,
    isViewingShared,
    sharedData,
    loadingShared,
    sharedWithMeTasks,
    currentActorName,
    sectionPermission,
    resolveUserName,
    openQuickShare,
    mutateSharedRow,
    toggleSharedTask,
  } = useSharedHome();
  const actorName = currentActorName;
  const canEditTasks = !isViewingShared || sectionPermission('home_tasks') === 'edit';

  const visibleSharedWithMeTasks = useMemo(
    () =>
      isViewingShared && activeSharedOwnerId
        ? sharedWithMeTasks.filter(t => t.ownerUserId !== activeSharedOwnerId)
        : sharedWithMeTasks,
    [isViewingShared, activeSharedOwnerId, sharedWithMeTasks]
  );

  const initialTypeFromUrl = (): UnifiedTypeFilter => {
    const t = searchParams.get('type');
    if (t === 'routine' || t === 'maintenance' || t === 'general') return t;
    return 'all';
  };

  const [localTasks, setLocalTasks] = useState<LifeTask[]>([]);
  const [projects, setProjects] = useState<HomeProject[]>([]);
  const [dayPlan, setDayPlan] = useState<DayPlan | undefined>(undefined);
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [typeFilter, setTypeFilter] = useState<UnifiedTypeFilter>(initialTypeFromUrl);
  const [routinePeriod, setRoutinePeriod] = useState<RoutinePeriodFilter>('all');
  const [showCompleted, setShowCompleted] = useState(false);
  const [showMaintPresets, setShowMaintPresets] = useState(false);
  const [quick, setQuick] = useState('');
  const [quickQty, setQuickQty] = useState('');
  const [quickType, setQuickType] = useState<'general' | 'maintenance' | 'routine'>(() => {
    const init = initialTypeFromUrl();
    return init === 'all' ? 'general' : init;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [localLoading, setLocalLoading] = useState(true);

  // Modals (reserved for deep editing!)
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [maintModalOpen, setMaintModalOpen] = useState(false);
  const [routineModalOpen, setRoutineModalOpen] = useState(false);
  const [editing, setEditing] = useState<LifeTask | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LifeTask | null>(null);
  const quickInputRef = useRef<HTMLInputElement>(null);
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>(() =>
    !shopping && searchParams.get('view') === 'calendar' ? 'calendar' : 'list'
  );
  const [showCalendarRoutines, setShowCalendarRoutines] = useState(false);
  const [calendarHomeFilter, setCalendarHomeFilter] = useState<UnifiedTypeFilter>('all');
  const [calendarRefreshKey, setCalendarRefreshKey] = useState(0);
  const today = getLocalDateString();

  const isCalendarView = viewMode === 'calendar' && !shopping;

  useEffect(() => {
    if (shopping) {
      setViewMode('list');
    } else if (searchParams.get('view') === 'calendar') {
      setViewMode('calendar');
    }
  }, [shopping, searchParams]);

  const changeViewMode = (next: 'list' | 'calendar') => {
    setViewMode(next);
    const nextParams = new URLSearchParams(searchParams);
    if (next === 'calendar') nextParams.set('view', 'calendar');
    else nextParams.delete('view');
    setSearchParams(nextParams, { replace: true });
  };

  // Sync URL ?type= param changes (e.g. redirects from /home/routines or /home/maintenance)
  useEffect(() => {
    const t = searchParams.get('type');
    if (t === 'routine' || t === 'maintenance' || t === 'general') {
      setTypeFilter(t);
      setQuickType(t);
    } else if (!t) {
      setTypeFilter('all');
    }
  }, [searchParams]);

  const changeTypeFilter = (next: UnifiedTypeFilter) => {
    setTypeFilter(next);
    if (next !== 'all') setQuickType(next);
    const nextParams = new URLSearchParams(searchParams);
    if (next === 'all') nextParams.delete('type');
    else nextParams.set('type', next);
    setSearchParams(nextParams, { replace: true });
  };

  useEffect(() => {
    const subscription = liveQuery(async () => ({
      tasks: await db.tasks.where('spaceId').equals('home').toArray(),
      projects: (await db.projects.toArray()).filter(project => !project.spaceId || project.spaceId === 'home'),
      dayPlan: await getDayPlan(today),
    })).subscribe({
      next: data => {
        setLocalTasks(data.tasks);
        setProjects(data.projects);
        setDayPlan(data.dayPlan);
        setLocalLoading(false);
      },
      error: () => {
        setError('تعذر تحميل القائمة. أعد فتح الصفحة.');
        setLocalLoading(false);
      },
    });
    return () => subscription.unsubscribe();
  }, [today]);

  const tasks = isViewingShared ? (sharedData?.tasks ?? []) : localTasks;
  const loading = isViewingShared ? loadingShared && !sharedData : localLoading;

  // All non-shopping tasks (or shopping-only if legacy shopping prop)
  const scoped = useMemo(
    () =>
      tasks.filter(task => (shopping ? isShoppingTask(task) : !isShoppingTask(task))),
    [tasks, shopping]
  );

  const counts = useMemo(() => {
    let general = 0;
    let maintenance = 0;
    let routine = 0;
    let routineDoneToday = 0;
    let completed = 0;

    for (const t of scoped) {
      const done = isHomeTaskDone(t, today);
      if (done) completed++;
      const kind = getTaskUnifiedType(t);
      if (kind === 'routine') {
        routine++;
        if (done) routineDoneToday++;
      } else if (kind === 'maintenance') {
        if (!done) maintenance++;
      } else {
        if (!done) general++;
      }
    }
    return { general, maintenance, routine, routineDoneToday, completed };
  }, [scoped, today]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scoped
      .filter(task => {
        if (q && !(task.title + ' ' + (task.description ?? '')).toLowerCase().includes(q)) {
          return false;
        }
        const done = isHomeTaskDone(task, today);
        if (shopping) {
          return showCompleted ? done : !done;
        }
        const kind = getTaskUnifiedType(task);
        if (typeFilter === 'all') {
          // Hide recurring routines by default in "الكل" to keep the view calm!
          if (kind === 'routine') return false;
        } else if (kind !== typeFilter) {
          return false;
        }
        if (typeFilter === 'routine' && routinePeriod !== 'all') {
          if (getRoutinePeriod(task) !== routinePeriod) return false;
        }
        if (typeFilter !== 'routine') {
          return showCompleted ? done : !done;
        }
        return true;
      })
      .sort(
        (a, b) =>
          Number(isHomeTaskDone(a, today)) - Number(isHomeTaskDone(b, today)) ||
          Number(b.priority === 'high') - Number(a.priority === 'high') ||
          (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')
      );
  }, [scoped, query, shopping, showCompleted, typeFilter, routinePeriod, today]);

  const action = async (callback: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await callback();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تعذر حفظ التغيير. حاول مرة أخرى.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (taskModalOpen || maintModalOpen || routineModalOpen) return;
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        target.closest('input,textarea,select,[role="dialog"],[contenteditable=true]')
      )
        return;
      if (event.key === '/' || event.key.toLowerCase() === 'n') {
        event.preventDefault();
        quickInputRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [taskModalOpen, maintModalOpen, routineModalOpen]);

  const addQuick = async () => {
    const title = quick.trim();
    if (!title || !canEditTasks) return;
    await action(async () => {
      let finalTitle = title;
      if (shopping) {
        let cleanName = title.replace(/^🛒\s*/, '').trim();
        let qtyPart = quickQty.trim() ? ` · ${quickQty.trim()}` : '';
        const match = cleanName.match(/^(.*?)\s*·\s*(.+)$/);
        if (match && !quickQty.trim()) {
          cleanName = match[1].trim();
          qtyPart = ` · ${match[2].trim()}`;
        }
        finalTitle = `🛒 ${cleanName}${qtyPart}`;
      }

      const newTask: LifeTask = shopping
        ? {
            id: crypto.randomUUID(),
            spaceId: 'home',
            title: finalTitle,
            priority: 'medium',
            isCompleted: false,
            createdAt: new Date().toISOString(),
          }
        : quickType === 'routine'
          ? {
              id: `routine_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              spaceId: 'home',
              title: finalTitle,
              priority: 'medium',
              isCompleted: false,
              isRecurring: true,
              recurrenceRule: 'daily',
              sourceType: 'routine',
              recurringCompletionDates: [],
              createdAt: new Date().toISOString(),
            }
          : {
              id: crypto.randomUUID(),
              spaceId: 'home',
              title: finalTitle,
              priority: 'medium',
              isCompleted: false,
              taskCategory: quickType === 'maintenance' ? 'maintenance' : 'general',
              sourceType: 'manual',
              createdAt: new Date().toISOString(),
            };

      if (isViewingShared && sharedData) {
        await mutateSharedRow('life_tasks', newTask.id, 'upsert', newTask as unknown as Record<string, unknown>);
      } else {
        await saveTask(newTask);
      }
      setQuick('');
      setQuickQty('');
      setQuery('');
      message.success(`أُضيفت «${title}»`);
    });
  };

  const handleQuickMaintenancePreset = async (presetTitle: string) => {
    if (!canEditTasks) return;
    await action(async () => {
      const newTask: LifeTask = {
        id: `task_maint_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        spaceId: 'home',
        title: presetTitle,
        priority: 'medium',
        dueDate: today,
        isCompleted: false,
        taskCategory: 'maintenance',
        sourceType: 'manual',
        createdAt: new Date().toISOString(),
      };
      if (isViewingShared && sharedData) {
        await mutateSharedRow('life_tasks', newTask.id, 'upsert', newTask as unknown as Record<string, unknown>);
      } else {
        await saveTask(newTask);
      }
      message.success(`تمت جدولة «${presetTitle}»`);
    });
  };

  const handleSeedDefaultRoutines = async () => {
    if (!canEditTasks) return;
    await action(async () => {
      for (const preset of DEFAULT_HOME_ROUTINES) {
        const newTask: LifeTask = {
          id: `routine_${preset.id}_${Date.now()}`,
          spaceId: 'home',
          title: preset.title,
          priority: 'medium',
          scheduledTime: preset.time,
          isCompleted: false,
          isRecurring: true,
          recurrenceRule: 'daily',
          sourceType: 'routine',
          recurringCompletionDates: [],
          createdAt: new Date().toISOString(),
        };
        if (isViewingShared && sharedData) {
          await mutateSharedRow('life_tasks', newTask.id, 'upsert', newTask as unknown as Record<string, unknown>);
        } else {
          await saveTask(newTask);
        }
      }
      message.success('تمت إضافة 6 روتينات خفيفة للبيت');
    });
  };

  const handleToggle = async (task: LifeTask) => {
    if (!canEditTasks) return;
    const done = isHomeTaskDone(task, today);
    await action(async () => {
      if (isViewingShared && sharedData) {
        await toggleSharedTask(sharedData.ownerUserId, task.id, !done);
        if (user?.id) {
          emitHomeCollabEvent(
            {
              actorUserId: user.id,
              actorName,
              kind: 'task_toggled',
              title: 'مهام البيت',
              detail: !done ? `أنجز «${task.title}» ✓` : `أعاد فتح «${task.title}»`,
              entityType: 'task',
              entityId: task.id,
              targetRoute: '/home/tasks',
              itemName: task.title,
            },
            sharedData.ownerUserId
          );
        }
      } else {
        await toggleTaskCompletion(task.id, today);
      }
    });
  };

  const toggleSelectForToday = async (task: LifeTask) => {
    const refKey = buildTaskRefKey(task.id);
    const selected = isItemSelectedForDay(dayPlan, refKey);
    await action(async () => {
      if (selected) {
        await removeItemFromDayPlan(today, refKey);
        message.info('أُزيلت من صفحة اليوم');
      } else {
        await addItemToDayPlan(today, {
          refKey,
          sourceType: 'task',
          taskId: task.id,
        });
        message.success(`أُضيفت «${task.title}» لصفحة اليوم`);
      }
    });
  };

  const openDetailedEditor = (task: LifeTask | null, forceKind?: 'general' | 'maintenance' | 'routine') => {
    setEditing(task);
    const kind = forceKind ?? (task ? getTaskUnifiedType(task) : quickType);
    if (kind === 'maintenance') setMaintModalOpen(true);
    else if (kind === 'routine') setRoutineModalOpen(true);
    else setTaskModalOpen(true);
  };

  const quickPlaceholder = shopping
    ? 'أضف احتياجًا (مثل: حليب، جبن، منظف)…'
    : quickType === 'maintenance'
      ? 'بند صيانة للبيت (مثال: فحص التكييف)…'
      : quickType === 'routine'
        ? 'روتين يومي للبيت (مثال: تهوية الغرف)…'
        : 'أضف مهمة للبيت…';

  const clearCompletedShopping = async () => {
    const completedTasks = scoped.filter(task => isHomeTaskDone(task, today));
    if (!completedTasks.length) return;
    await action(async () => {
      for (const t of completedTasks) {
        await deleteTask(t.id);
      }
      message.success(`تم مسح ${completedTasks.length} عنصر مكتمل`);
    });
  };

  const progressPercent = scoped.length
    ? Math.round((counts.completed / scoped.length) * 100)
    : 0;

  return (
    <SharedSectionGate section="home_tasks" title="مهام البيت">
      <section className="flex min-w-0 flex-col gap-4 text-home-text" dir="rtl">
        {!canEditTasks && <ReadOnlyBanner sectionLabel="مهام البيت" />}

        {!shopping && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 rounded-xl border border-home-border bg-home-raised p-1">
              <button
                type="button"
                onClick={() => changeViewMode('list')}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-all cursor-pointer',
                  !isCalendarView
                    ? 'bg-home-panel text-home-text shadow-xs'
                    : 'text-home-muted hover:text-home-text'
                )}
              >
                <ListChecks size={14} />
                <span>قائمة</span>
              </button>
              <button
                type="button"
                onClick={() => changeViewMode('calendar')}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-all cursor-pointer',
                  isCalendarView
                    ? 'bg-home-panel text-home-text shadow-xs'
                    : 'text-home-muted hover:text-home-text'
                )}
              >
                <Calendar size={14} />
                <span>تقويم</span>
              </button>
            </div>

            {isCalendarView && (
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex items-center gap-1 rounded-xl border border-home-border bg-home-raised p-1">
                  {(
                    [
                      {
                        key: 'all' as const,
                        label: 'الكل',
                        count:
                          counts.general +
                          counts.maintenance +
                          (showCalendarRoutines ? counts.routine : 0),
                      },
                      { key: 'general' as const, label: 'عادية', count: counts.general },
                      { key: 'maintenance' as const, label: 'صيانة', count: counts.maintenance },
                      { key: 'routine' as const, label: 'روتين', count: counts.routine },
                    ]
                  ).map(tab => {
                    const active = calendarHomeFilter === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => {
                          setCalendarHomeFilter(tab.key);
                          if (tab.key === 'routine') setShowCalendarRoutines(true);
                        }}
                        className={cn(
                          'inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold transition-colors cursor-pointer',
                          active
                            ? 'bg-home-panel text-home-text shadow-xs'
                            : 'text-home-muted hover:text-home-text'
                        )}
                      >
                        <span>{tab.label}</span>
                        <span className="font-mono text-[10px] opacity-70">{tab.count}</span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowCalendarRoutines(v => {
                      const next = !v;
                      if (!next && calendarHomeFilter === 'routine') {
                        setCalendarHomeFilter('all');
                      }
                      return next;
                    });
                  }}
                  className={cn(
                    'inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors cursor-pointer',
                    showCalendarRoutines
                      ? 'border-home-accent/50 bg-home-selection text-home-selection-text'
                      : 'border-home-border bg-home-panel text-home-muted hover:text-home-text'
                  )}
                >
                  <Repeat size={13} />
                  <span>
                    {showCalendarRoutines
                      ? `الروتين ظاهر (${counts.routine})`
                      : `إظهار الروتين (${counts.routine})`}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-warning-border bg-warning-soft px-3.5 py-2.5 text-xs font-bold text-warning-text">
            {error}
          </div>
        )}

        {isCalendarView ? (
          <div className="min-w-0">
            <Suspense fallback={<div className="p-8 text-center text-sm text-home-muted">جارٍ تحميل التقويم…</div>}>
            <ClickUpCalendar
              mode="space"
              spaceId="home"
              scopeKeyOverride={
                isViewingShared && sharedData
                  ? `home:shared:${sharedData.ownerUserId}:tasks`
                  : undefined
              }
              readOnly={!canEditTasks}
              externalData={
                isViewingShared && sharedData
                  ? { tasks: sharedData.tasks, projects: sharedData.projects }
                  : undefined
              }
              onExternalSaveTask={
                isViewingShared && sharedData && canEditTasks
                  ? async (task) => {
                      await mutateSharedRow(
                        'life_tasks',
                        task.id,
                        'upsert',
                        task as unknown as Record<string, unknown>
                      );
                      if (user?.id) {
                        emitHomeCollabEvent(
                          {
                            actorUserId: user.id,
                            actorName,
                            kind: 'task_toggled',
                            title: 'مهام البيت',
                            detail: `حدّث مهمة «${task.title}»`,
                            entityType: 'task',
                            entityId: task.id,
                            targetRoute: '/home/tasks?view=calendar',
                            itemName: task.title,
                          },
                          sharedData.ownerUserId
                        );
                      }
                    }
                  : undefined
              }
              onExternalDeleteTask={
                isViewingShared && sharedData && canEditTasks
                  ? async (id) => {
                      await mutateSharedRow('life_tasks', id, 'delete', null);
                    }
                  : undefined
              }
              excludeRecurring={!showCalendarRoutines && calendarHomeFilter !== 'routine'}
              homeCategoryFilter={calendarHomeFilter}
              defaultHomeKind={
                calendarHomeFilter === 'maintenance'
                  ? 'maintenance'
                  : calendarHomeFilter === 'routine'
                  ? 'routine'
                  : 'general'
              }
              refreshKey={calendarRefreshKey}
              onTaskCreated={created => {
                if (created.isRecurring && !isMaintenanceTask(created)) {
                  setShowCalendarRoutines(true);
                }
              }}
              onOpenTask={task => {
                if (isViewingShared && !canEditTasks) {
                  return false;
                }
                openDetailedEditor(task);
                return true;
              }}
              onTasksChanged={() => setCalendarRefreshKey(k => k + 1)}
              className="h-[calc(100vh-220px)] min-h-[540px]"
            />
            </Suspense>
          </div>
        ) : (
        <>

        {/* Legacy Shopping progress header */}
        {shopping && scoped.length > 0 && (
          <div className="home-card-shadow flex flex-col gap-2 rounded-2xl border border-home-border bg-home-panel px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-extrabold text-home-text">
                تم شراء {counts.completed} من {scoped.length} صنف ({progressPercent}%)
              </span>
              {counts.completed > 0 && (
                <Popconfirm
                  title={`مسح ${counts.completed} من العناصر المكتملة؟`}
                  okText="مسح"
                  cancelText="إلغاء"
                  okButtonProps={{ danger: true }}
                  onConfirm={() => void clearCompletedShopping()}
                >
                  <button
                    type="button"
                    disabled={busy}
                    className="inline-flex h-8.5 items-center gap-1.5 rounded-xl border border-home-border bg-home-raised px-3 text-xs font-bold text-home-muted hover:text-rose-500"
                  >
                    <CheckCheck size={14} />
                    <span>مسح المكتمل</span>
                  </button>
                </Popconfirm>
              )}
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-home-raised">
              <div
                className="h-full rounded-full bg-gradient-to-l from-emerald-400 to-teal-500 transition-[width] duration-400"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}

        {/* Shared-with-me individual tasks section */}
        {!shopping && visibleSharedWithMeTasks.length > 0 && (
          <div className="home-card-shadow rounded-2xl border border-home-border bg-home-panel p-4">
            <div className="mb-2.5 flex items-center gap-2 text-xs font-extrabold text-home-text">
              <span className="grid size-7 place-items-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                <Users size={14} />
              </span>
              <span>مهام مشتركة معي ({visibleSharedWithMeTasks.length})</span>
            </div>
            <div className="divide-y divide-home-border">
              {visibleSharedWithMeTasks.map(item => {
                const done = Boolean(item.task.isCompleted);
                const canEdit = item.permission === 'edit';
                return (
                  <div
                    key={item.grantId}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0.5 last:pb-0"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <button
                        type="button"
                        disabled={busy || !canEdit}
                        onClick={() =>
                          void action(async () => {
                            await toggleSharedTask(item.ownerUserId, item.task.id, !done);
                            if (user?.id) {
                              emitHomeCollabEvent(
                                {
                                  actorUserId: user.id,
                                  actorName,
                                  kind: 'task_toggled',
                                  title: 'مهمة مشتركة',
                                  detail: !done
                                    ? `أنجز المهمة «${item.task.title}» ✓`
                                    : `أعاد فتح المهمة «${item.task.title}»`,
                                },
                                item.ownerUserId
                              );
                            }
                          })
                        }
                        aria-label={item.task.title}
                        className={`grid size-6 shrink-0 place-items-center rounded-full border-2 transition-all ${
                          done
                            ? 'border-success-base bg-success-base text-on-accent'
                            : canEdit
                              ? 'border-border-strong text-transparent hover:border-success-base'
                              : 'cursor-not-allowed border-border-subtle text-transparent opacity-60'
                        }`}
                      >
                        <Check size={12} strokeWidth={3} />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className={`truncate text-sm font-bold ${done ? 'text-home-muted line-through' : 'text-home-text'}`}>
                          {item.task.title}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-home-muted">
                          <span>من: {item.ownerDisplayName}</span>
                          <span>· {canEdit ? 'مشاهدة وتعديل' : 'مشاهدة فقط'}</span>
                          {item.task.dueDate && <span>· الموعد: {item.task.dueDate}</span>}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 1. SMART QUICK-ADD BAR (Normal / Maintenance / Routine — Zero Modals!) */}
        {canEditTasks && (
          <form
            className="home-card-shadow flex flex-col gap-2.5 rounded-2xl border border-home-border bg-home-panel p-3.5 transition-colors focus-within:border-home-accent"
            onSubmit={event => {
              event.preventDefault();
              void addQuick();
            }}
          >
            <div className="flex items-center gap-2">
              <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-home-accent-soft text-home-accent">
                <Plus size={18} strokeWidth={2.4} />
              </span>
              <input
                ref={quickInputRef}
                value={quick}
                maxLength={200}
                onChange={event => setQuick(event.target.value)}
                onFocus={event => {
                  const formEl = event.currentTarget.closest('form');
                  if (!formEl) return;
                  window.setTimeout(() => {
                    formEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }, 180);
                }}
                placeholder={quickPlaceholder}
                className="min-w-0 flex-1 bg-transparent text-sm font-medium text-home-text outline-none placeholder:text-home-muted"
              />
              {shopping && (
                <input
                  value={quickQty}
                  maxLength={60}
                  onChange={event => setQuickQty(event.target.value)}
                  placeholder="الكمية…"
                  className="w-24 shrink-0 border-s border-home-border bg-transparent ps-2 text-xs text-home-text outline-none placeholder:text-home-muted"
                />
              )}
              <button
                type="submit"
                disabled={busy || !quick.trim()}
                className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-home-button px-4 text-xs font-extrabold text-home-button-text shadow-xs transition-all hover:bg-home-button-hover active:scale-[0.98] disabled:opacity-45 cursor-pointer"
              >
                <span>إضافة</span>
              </button>
            </div>

            {!shopping && (
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar">
                  {(
                    [
                      { key: 'general', label: 'عادية', icon: <ListChecks size={13} /> },
                      { key: 'maintenance', label: 'صيانة', icon: <Wrench size={13} /> },
                      { key: 'routine', label: 'روتين', icon: <Repeat size={13} /> },
                    ] as const
                  ).map(opt => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setQuickType(opt.key)}
                      className={cn(
                        'snap-start shrink-0 min-h-8 px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer',
                        quickType === opt.key
                          ? 'border-home-accent/45 bg-home-selection text-home-selection-text'
                          : 'border-transparent bg-home-raised/70 text-home-muted hover:text-home-text'
                      )}
                    >
                      {opt.icon}
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>

                {!isViewingShared && (
                  <button
                    type="button"
                    onClick={() => openDetailedEditor(null, quickType)}
                    className="shrink-0 min-h-8 px-2.5 text-[11px] font-bold text-home-muted hover:text-home-accent cursor-pointer"
                  >
                    بتفاصيل +
                  </button>
                )}
              </div>
            )}
          </form>
        )}

        {/* 2. UNIFIED 4-FILTER BAR (Horizontal Snap Pills) */}
        {!shopping && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5 max-w-full">
              {(
                [
                  { key: 'all', label: 'الكل', count: counts.general + counts.maintenance },
                  { key: 'general', label: 'عادية', count: counts.general },
                  { key: 'maintenance', label: 'صيانة', count: counts.maintenance },
                  { key: 'routine', label: 'روتين', count: counts.routine },
                ] as const
              ).map(tab => {
                const active = typeFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => changeTypeFilter(tab.key)}
                    className={cn(
                      'snap-start shrink-0 min-h-10 px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer',
                      active
                        ? 'border-home-accent/45 bg-home-panel text-home-text shadow-xs'
                        : 'border-transparent bg-home-raised/70 text-home-muted hover:text-home-text'
                    )}
                  >
                    <span>{tab.label}</span>
                    <span className="font-mono text-[11px] opacity-70">{tab.count}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {typeFilter !== 'routine' && counts.completed > 0 && (
                <button
                  type="button"
                  onClick={() => setShowCompleted(v => !v)}
                  className={cn(
                    'min-h-9 px-3 rounded-xl border text-[11px] font-bold cursor-pointer transition-colors',
                    showCompleted
                      ? 'border-home-green-border bg-home-green-bg text-home-green-text'
                      : 'border-home-border bg-home-panel text-home-muted hover:text-home-text'
                  )}
                >
                  المكتمل ({counts.completed})
                </button>
              )}

              <button
                type="button"
                onClick={() => setSearchOpen(v => !v)}
                aria-label="بحث"
                className={cn(
                  'size-9 rounded-xl border flex items-center justify-center cursor-pointer transition-colors',
                  searchOpen || query
                    ? 'border-home-accent bg-home-selection text-home-accent'
                    : 'border-home-border bg-home-panel text-home-muted hover:text-home-text'
                )}
              >
                <Search size={15} />
              </button>
            </div>
          </div>
        )}

        {/* Expandable Search Input */}
        <AnimatePresence initial={false}>
          {(searchOpen || query) && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <Input
                allowClear
                value={query}
                onChange={e => setQuery(e.target.value)}
                prefix={<Search size={14} className="text-home-muted" />}
                placeholder="ابحث داخل مهام البيت…"
                className="rounded-xl"
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Quiet Routine Rhythm Strip inside "الكل" (Anti-Noise!) */}
        {!shopping && typeFilter === 'all' && counts.routine > 0 && !showCompleted && (
          <button
            type="button"
            onClick={() => changeTypeFilter('routine')}
            className="flex items-center justify-between gap-2 rounded-2xl border border-home-border bg-home-raised/55 px-4 py-2.5 text-xs font-bold text-home-text hover:border-home-accent/50 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Repeat size={14} className="text-home-accent" />
              <span>
                إيقاع الروتين اليوم: <strong className="font-mono">{counts.routineDoneToday}/{counts.routine}</strong>
              </span>
            </span>
            <span className="text-[11px] text-home-muted">اضغط للعرض</span>
          </button>
        )}

        {/* Contextual Controls for Maintenance */}
        {!shopping && typeFilter === 'maintenance' && canEditTasks && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setShowMaintPresets(v => !v)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-home-border bg-home-panel px-3 text-xs font-bold text-home-muted hover:text-home-text cursor-pointer"
            >
              <Wrench size={13} className="text-home-accent" />
              <span>صيانات وقائية مقترحة</span>
              <ChevronDown size={13} className={cn('transition-transform', showMaintPresets && 'rotate-180')} />
            </button>
            <AnimatePresence initial={false}>
              {showMaintPresets && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden flex flex-wrap gap-1.5 pt-1"
                >
                  {MAINTENANCE_PRESETS.map(preset => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => void handleQuickMaintenancePreset(preset)}
                      className="min-h-9 rounded-xl border border-home-border bg-home-panel px-3 text-xs font-bold text-home-text hover:border-home-accent cursor-pointer"
                    >
                      + {preset}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Contextual Controls for Routine */}
        {!shopping && typeFilter === 'routine' && (
          <div className="space-y-2.5">
            {counts.routine > 0 && (
              <div className="rounded-2xl border border-home-border bg-home-panel px-4 py-3 space-y-2">
                <div className="flex items-center justify-between text-xs font-extrabold">
                  <span>إيقاع البيت اليومي</span>
                  <span className="font-mono text-home-accent">
                    {counts.routineDoneToday} من {counts.routine}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-home-raised overflow-hidden">
                  <motion.div
                    className="h-full rounded-full bg-home-button"
                    initial={false}
                    animate={{ width: `${counts.routine ? Math.round((counts.routineDoneToday / counts.routine) * 100) : 0}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar">
              {(
                [
                  { key: 'all', label: 'الكل' },
                  { key: 'morning', label: 'صباحي' },
                  { key: 'evening', label: 'مسائي' },
                  { key: 'weekly', label: 'أسبوعي' },
                ] as const
              ).map(p => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setRoutinePeriod(p.key)}
                  className={cn(
                    'snap-start shrink-0 min-h-8 px-3 rounded-lg border text-[11px] font-bold cursor-pointer',
                    routinePeriod === p.key
                      ? 'border-home-accent/45 bg-home-selection text-home-selection-text'
                      : 'border-transparent bg-home-raised/70 text-home-muted hover:text-home-text'
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 3. UNIFIED TASK LIST */}
        {loading ? (
          <div className="space-y-2.5">
            <div className="h-16 animate-pulse rounded-2xl bg-home-raised/70" />
            <div className="h-16 animate-pulse rounded-2xl bg-home-raised/60" />
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-3xl border border-home-border bg-home-panel p-8 text-center space-y-3">
            <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-home-accent-soft text-home-accent">
              {typeFilter === 'maintenance' ? <Wrench size={22} /> : typeFilter === 'routine' ? <Repeat size={22} /> : <ListChecks size={22} />}
            </div>
            <p className="text-sm font-black text-home-text">
              {typeFilter === 'maintenance'
                ? 'كل أجهزة البيت بخير'
                : typeFilter === 'routine'
                  ? 'مافيش روتينات بيت مسجلة لسه'
                  : 'البيت مرتب ومافيش مهام معلقة'}
            </p>
            <p className="text-xs text-home-muted max-w-sm mx-auto leading-relaxed">
              {typeFilter === 'maintenance'
                ? 'تقدر تجدول صيانة وقائية بضغطة من «صيانات وقائية مقترحة» بالأعلى.'
                : typeFilter === 'routine'
                  ? 'استورد ٦ روتينات خفيفة بضغطة واحدة أو اكتب روتينك في الشريط بالأعلى.'
                  : 'اكتب أي طلب سريع بالأعلى وقت ما يخطر ببالك.'}
            </p>
            {typeFilter === 'routine' && counts.routine === 0 && canEditTasks && (
              <button
                type="button"
                onClick={() => void handleSeedDefaultRoutines()}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-home-button px-4 text-xs font-extrabold text-home-button-text cursor-pointer"
              >
                <Download size={15} />
                <span>استيراد ٦ روتينات مقترحة</span>
              </button>
            )}
          </div>
        ) : (
          <ul className="home-card-shadow divide-y divide-home-border overflow-hidden rounded-3xl border border-home-border bg-home-panel">
            {visible.map(task => {
              const done = isHomeTaskDone(task, today);
              const kind = getTaskUnifiedType(task);
              const refKey = buildTaskRefKey(task.id);
              const selectedForToday = isItemSelectedForDay(dayPlan, refKey);
              const completedByName =
                done && task.completedByUserId && task.completedByUserId !== currentUserId
                  ? resolveUserName(task.completedByUserId)
                  : null;
              const assignedToName =
                task.assignedUserId && task.assignedUserId !== currentUserId
                  ? resolveUserName(task.assignedUserId)
                  : null;

              return (
                <li
                  key={task.id}
                  className="flex items-center gap-2.5 px-3.5 py-3 transition-colors hover:bg-home-raised/45"
                >
                  <button
                    type="button"
                    disabled={busy || !canEditTasks}
                    onClick={() => void handleToggle(task)}
                    aria-label={done ? `إعادة فتح ${task.title}` : `إتمام ${task.title}`}
                    className="grid min-w-11 min-h-11 -m-1.5 shrink-0 place-items-center cursor-pointer disabled:cursor-not-allowed"
                  >
                    <span
                      className={cn(
                        'grid size-6 place-items-center rounded-full border-2 transition-all',
                        done
                          ? 'border-success-base bg-success-base text-on-accent'
                          : 'border-border-strong hover:border-home-accent'
                      )}
                    >
                      {done && <Check size={13} strokeWidth={3} />}
                    </span>
                  </button>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div
                      className={cn(
                        'text-sm font-bold leading-snug break-words',
                        done ? 'text-home-muted line-through' : 'text-home-text'
                      )}
                    >
                      {task.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold text-home-muted">
                      {!shopping && typeFilter === 'all' && kind === 'maintenance' && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-warning-border bg-warning-soft px-1.5 py-0.5 text-warning-text">
                          <Wrench size={10} />
                          صيانة
                        </span>
                      )}
                      {task.dueDate && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Calendar size={10} />
                          {task.dueDate}
                        </span>
                      )}
                      {task.scheduledTime && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Clock size={10} />
                          {task.scheduledTime}
                        </span>
                      )}
                      {completedByName && (
                        <span className="rounded-md bg-emerald-500/12 px-1.5 py-0.5 text-emerald-600 dark:text-emerald-300">
                          أنجزها {completedByName} ✓
                        </span>
                      )}
                      {assignedToName && !done && (
                        <span className="rounded-md bg-home-accent-soft px-1.5 py-0.5 text-home-accent">
                          مسندة لـ {assignedToName}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {!shopping && !done && !isViewingShared && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void toggleSelectForToday(task)}
                        className={cn(
                          'inline-flex min-h-9 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold transition-colors cursor-pointer',
                          selectedForToday
                            ? 'border-home-green-border bg-home-green-bg text-home-green-text'
                            : 'border-home-border bg-home-raised text-home-text hover:border-home-accent hover:text-home-accent'
                        )}
                      >
                        {selectedForToday ? <Check size={12} /> : <CalendarPlus size={12} />}
                        <span className="hidden sm:inline">{selectedForToday ? 'في يومي' : 'أضف ليومي'}</span>
                      </button>
                    )}

                    {!shopping && !isViewingShared && (
                      <Tooltip title="مشاركة المهمة">
                        <button
                          type="button"
                          aria-label={'مشاركة ' + task.title}
                          onClick={() =>
                            openQuickShare({
                              mode: 'task',
                              preselectedTaskId: task.id,
                              preselectedTaskTitle: task.title,
                            })
                          }
                          className="grid size-9 place-items-center rounded-xl text-home-muted hover:bg-home-raised hover:text-home-accent cursor-pointer"
                        >
                          <Share2 size={14} />
                        </button>
                      </Tooltip>
                    )}

                    {canEditTasks && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            aria-label="خيارات المهمة"
                            className="grid size-9 place-items-center rounded-xl text-home-muted hover:bg-home-raised hover:text-home-text cursor-pointer"
                          >
                            <MoreVertical size={15} />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="font-['Tajawal']">
                          {!isViewingShared && (
                            <DropdownMenuItem onClick={() => openDetailedEditor(task)}>
                              <Pencil size={14} />
                              <span>تعديل</span>
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem destructive onClick={() => setDeleteTarget(task)}>
                            <Trash2 size={14} />
                            <span>حذف</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        </>
        )}

        {/* Deep Edit Modals */}
        <HomeTaskModal
          isOpen={taskModalOpen}
          onClose={() => setTaskModalOpen(false)}
          onSaveTaskOverride={
            isViewingShared && sharedData && canEditTasks
              ? async task => {
                  await mutateSharedRow(
                    'life_tasks',
                    task.id,
                    'upsert',
                    task as unknown as Record<string, unknown>
                  );
                }
              : undefined
          }
          onTaskSaved={() => {
            setTaskModalOpen(false);
            setCalendarRefreshKey(k => k + 1);
          }}
          initialTask={editing}
          homeProjects={isViewingShared ? (sharedData?.projects ?? []) : projects}
          defaultCategory={shopping ? 'shopping' : 'general'}
        />

        <HomeMaintenanceModal
          isOpen={maintModalOpen}
          onClose={() => setMaintModalOpen(false)}
          onSaveTaskOverride={
            isViewingShared && sharedData && canEditTasks
              ? async task => {
                  await mutateSharedRow(
                    'life_tasks',
                    task.id,
                    'upsert',
                    task as unknown as Record<string, unknown>
                  );
                }
              : undefined
          }
          onMaintenanceSaved={() => {
            setMaintModalOpen(false);
            setCalendarRefreshKey(k => k + 1);
          }}
          initialTask={editing}
        />

        <HomeRoutineModal
          isOpen={routineModalOpen}
          onClose={() => setRoutineModalOpen(false)}
          onSaveTaskOverride={
            isViewingShared && sharedData && canEditTasks
              ? async task => {
                  await mutateSharedRow(
                    'life_tasks',
                    task.id,
                    'upsert',
                    task as unknown as Record<string, unknown>
                  );
                }
              : undefined
          }
          onRoutineSaved={() => {
            setRoutineModalOpen(false);
            setCalendarRefreshKey(k => k + 1);
          }}
          initialRoutine={editing}
        />

        <ConfirmOverlay
          open={Boolean(deleteTarget)}
          title={`حذف «${deleteTarget?.title ?? ''}»؟`}
          description="سيتم حذف المهمة من مهام البيت."
          confirmLabel="حذف"
          cancelLabel="إلغاء"
          onConfirm={() => {
            if (!deleteTarget) return;
            const target = deleteTarget;
            setDeleteTarget(null);
            void action(async () => {
              if (isViewingShared && sharedData) {
                await mutateSharedRow('life_tasks', target.id, 'delete', null);
              } else {
                await deleteTask(target.id);
              }
              message.success('تم حذف المهمة');
            });
          }}
          onCancel={() => setDeleteTarget(null)}
        />
      </section>
    </SharedSectionGate>
  );
}
