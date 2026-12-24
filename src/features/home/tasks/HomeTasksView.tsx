import { useEffect, useMemo, useRef, useState } from 'react';
import { App, Input, Popconfirm, Tooltip } from 'antd';
import { liveQuery } from 'dexie';
import {
  Plus,
  Pencil,
  Trash2,
  ShoppingBasket,
  ListChecks,
  CheckCheck,
  CalendarPlus,
  Check,
  Clock,
  Calendar,
  Search,
  Share2,
  Users,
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
import { isShoppingTask, isMaintenanceTask, isHomeTaskDone } from '../homeTasks';

export function parseShoppingTitle(rawTitle: string) {
  const clean = rawTitle.replace(/^🛒\s*/, '').trim();
  const match = clean.match(/^(.*?)\s*·\s*(.+)$/);
  if (match) {
    return { name: match[1].trim(), quantity: match[2].trim() };
  }
  return { name: clean, quantity: '' };
}

type HomeTaskFilter = 'pending' | 'quick' | 'later' | 'completed' | 'all';

export function HomeTasksView({ shopping = false }: { shopping?: boolean }) {
  const { message } = App.useApp();
  const { user } = useAuth();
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
  // Deduplicate individual shared tasks that already belong to the currently open shared home
  const visibleSharedWithMeTasks = useMemo(
    () =>
      isViewingShared && activeSharedOwnerId
        ? sharedWithMeTasks.filter(t => t.ownerUserId !== activeSharedOwnerId)
        : sharedWithMeTasks,
    [isViewingShared, activeSharedOwnerId, sharedWithMeTasks]
  );
  const [localTasks, setLocalTasks] = useState<LifeTask[]>([]);
  const [projects, setProjects] = useState<HomeProject[]>([]);
  const [dayPlan, setDayPlan] = useState<DayPlan | undefined>(undefined);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<HomeTaskFilter>('pending');
  const [quick, setQuick] = useState('');
  const [quickQty, setQuickQty] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [localLoading, setLocalLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<LifeTask | null>(null);
  const quickInputRef = useRef<HTMLInputElement>(null);
  const today = getLocalDateString();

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

  const scoped = useMemo(
    () =>
      tasks.filter(task =>
        shopping ? isShoppingTask(task) : !isShoppingTask(task) && !task.isRecurring && !isMaintenanceTask(task)
      ),
    [tasks, shopping]
  );

  const matchesTaskFilter = (task: LifeTask, targetFilter: HomeTaskFilter) => {
    const done = isHomeTaskDone(task, today);
    if (shopping) {
      if (targetFilter === 'all') return true;
      if (targetFilter === 'completed') return done;
      return !done;
    }
    const isDeferred = Boolean(
      task.isSomeday ||
      task.status === 'WAITING' ||
      (task.availableFrom && task.availableFrom > today)
    );
    const isReviewDue = Boolean(task.reviewDate && task.reviewDate <= today);
    if (targetFilter === 'all') return true;
    if (targetFilter === 'completed') return done;
    if (targetFilter === 'later') return !done && (isDeferred || isReviewDue);
    if (targetFilter === 'quick') return !done && !isDeferred && Boolean(task.estimatedMinutes && task.estimatedMinutes <= 15);
    return !done && !isDeferred;
  };

  const visible = scoped
    .filter(
      task =>
        (!query.trim() || (task.title + ' ' + (task.description ?? '')).toLowerCase().includes(query.trim().toLowerCase())) &&
        matchesTaskFilter(task, filter)
    )
    .sort(
      (a, b) =>
        Number(isHomeTaskDone(a, today)) - Number(isHomeTaskDone(b, today)) ||
        Number(b.priority === 'high') - Number(a.priority === 'high') ||
        (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')
    );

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

  const completedCount = useMemo(
    () => scoped.filter(task => isHomeTaskDone(task, today)).length,
    [scoped, today]
  );
  const totalCount = scoped.length;
  const progressPercent = totalCount ? Math.round((completedCount / totalCount) * 100) : 0;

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

  useEffect(() => {
    if (modal || editing) return;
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
  }, [modal, editing]);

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
      const newTask: LifeTask = {
        id: crypto.randomUUID(),
        spaceId: 'home',
        title: finalTitle,
        priority: 'medium',
        isCompleted: false,
        taskCategory: shopping ? undefined : 'general',
        createdAt: new Date().toISOString(),
      };
      if (isViewingShared && sharedData) {
        await mutateSharedRow('life_tasks', newTask.id, 'upsert', newTask as unknown as Record<string, unknown>);
      } else {
        await saveTask(newTask);
      }
      setQuick('');
      setQuickQty('');
      setFilter('pending');
      setQuery('');
      message.success(`أُضيفت «${title}»`);
    });
  };

  const toggleSelectForToday = async (task: LifeTask) => {
    const refKey = buildTaskRefKey(task.id);
    const selected = isItemSelectedForDay(dayPlan, refKey);
    await action(async () => {
      if (selected) {
        await removeItemFromDayPlan(today, refKey);
      } else {
        await addItemToDayPlan(today, {
          refKey,
          sourceType: 'task',
          taskId: task.id,
        });
      }
    });
  };

  const filterItems: Array<{ key: HomeTaskFilter; label: string }> = shopping
    ? [
        { key: 'pending', label: 'لم تُشترَ' },
        { key: 'completed', label: 'تم الشراء' },
        { key: 'all', label: 'الكل' },
      ]
    : [
        { key: 'pending', label: 'جاهز للتنفيذ' },
        { key: 'quick', label: 'سريعة ≤ 15 د' },
        { key: 'later', label: 'لاحقًا' },
        { key: 'completed', label: 'المكتملة' },
        { key: 'all', label: 'الكل' },
      ];

  return (
    <SharedSectionGate section="home_tasks" title="المهام المنزلية">
    <section className="flex min-w-0 flex-col gap-4.5 text-home-text" dir="rtl">
      {!canEditTasks && <ReadOnlyBanner sectionLabel="المهام المنزلية" />}
      {shopping && totalCount > 0 && (
        <div className="home-card-shadow flex flex-col gap-2 rounded-2xl border border-home-border bg-home-panel px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-extrabold text-home-text">
                {progressPercent === 100
                  ? 'اكتملت جميع المشتريات بنجاح'
                  : `تم شراء ${completedCount} من ${totalCount} صنف (${progressPercent}%)`}
              </span>
              <span className="text-xs text-home-muted">
                {totalCount - completedCount > 0
                  ? `متبقي ${totalCount - completedCount} صنف للشراء`
                  : 'عربة التسوق جاهزة تمامًا'}
              </span>
            </div>
            {completedCount > 0 && (
              <Popconfirm
                title={`مسح ${completedCount} من العناصر المكتملة؟`}
                okText="مسح"
                cancelText="إلغاء"
                okButtonProps={{ danger: true }}
                onConfirm={() => void clearCompletedShopping()}
              >
                <button
                  type="button"
                  disabled={busy}
                  className="inline-flex h-8.5 items-center gap-1.5 rounded-xl border border-home-border bg-home-raised px-3 text-xs font-bold text-home-muted transition-colors hover:border-rose-500/40 hover:text-rose-500"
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
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-home-text">
              <span className="grid size-7 place-items-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                <Users size={14} />
              </span>
              <span>مهام مشتركة معي ({visibleSharedWithMeTasks.length})</span>
            </div>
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
                      title={canEdit ? 'تبديل حالة الإنجاز' : 'مشاهدة فقط'}
                      className={`grid size-5.5 shrink-0 place-items-center rounded-full border-2 transition-all ${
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
                      <div
                        className={`truncate text-sm font-bold ${
                          done ? 'text-home-muted line-through' : 'text-home-text'
                        }`}
                      >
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

      {/* ================= 1. QUICK ADD COMPOSER ================= */}
      {canEditTasks && (
        <form
          className="home-card-shadow flex items-center gap-2.5 rounded-2xl border border-home-border bg-home-panel p-3.5 transition-colors focus-within:border-home-accent"
          onSubmit={event => {
            event.preventDefault();
            void addQuick();
          }}
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-home-accent-soft text-home-accent">
            <Plus size={18} strokeWidth={2.4} />
          </span>
          <input
            ref={quickInputRef}
            value={quick}
            maxLength={200}
            onChange={event => setQuick(event.target.value)}
            placeholder={
              shopping
                ? 'أضف احتياجًا (مثل: حليب، جبن، منظف)…'
                : 'أضف مهمة منزلية سريعة واضغط Enter… (/)'
            }
            className="min-w-0 flex-1 bg-transparent text-sm font-medium text-home-text outline-none placeholder:text-home-muted"
          />
          {shopping && (
            <input
              value={quickQty}
              maxLength={60}
              onChange={event => setQuickQty(event.target.value)}
              placeholder="الكمية…"
              className="w-28 shrink-0 border-s border-home-border bg-transparent ps-2.5 text-xs font-medium text-home-text outline-none placeholder:text-home-muted"
            />
          )}
          <button
            type="submit"
            disabled={busy || !quick.trim()}
            className="inline-flex h-9.5 shrink-0 items-center gap-1.5 rounded-xl bg-home-button px-4 text-xs font-extrabold text-home-button-text shadow-xs transition-all hover:bg-home-button-hover active:scale-[0.98] disabled:opacity-45"
          >
            <span>إضافة</span>
          </button>
        </form>
      )}

      {/* ================= 2. SEGMENTED TABS + SEARCH + DETAILED ADD ================= */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          className="flex items-center gap-1 overflow-x-auto rounded-xl bg-home-raised p-1 [scrollbar-width:none]"
          aria-label="حالة العناصر"
        >
          {filterItems.map(item => {
            const count = scoped.filter(task => matchesTaskFilter(task, item.key)).length;
            const active = filter === item.key;
            return (
              <button
                type="button"
                key={item.key}
                aria-pressed={active}
                onClick={() => setFilter(item.key)}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                  active
                    ? 'bg-home-panel text-home-text shadow-xs'
                    : 'text-home-muted hover:text-home-text'
                }`}
              >
                <span>{item.label}</span>
                <span className="ms-1.5 tabular-nums opacity-65">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            allowClear
            prefix={<Search size={14} className="text-home-muted" />}
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder={shopping ? 'بحث في المشتريات…' : 'بحث في المهام…'}
            aria-label={shopping ? 'البحث في المشتريات' : 'البحث في المهام'}
            className="w-[160px]! sm:w-[210px]!"
          />
          {!isViewingShared && canEditTasks && (
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setModal(true);
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-home-border bg-home-panel px-3.5 text-xs font-bold text-home-text transition-colors hover:border-home-accent hover:text-home-accent"
            >
              <Plus size={15} />
              <span>إضافة بتفاصيل</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <p
          className="rounded-xl border border-rose-500/30 bg-home-error-bg px-4 py-3 text-xs font-bold text-home-error-text"
          role="alert"
        >
          {error}
        </p>
      )}

      {/* ================= 3. TASKS LIST ================= */}
      {loading ? (
        <div className="flex flex-col gap-2.5">
          <div className="h-14 animate-pulse rounded-2xl bg-home-raised/70" />
          <div className="h-14 animate-pulse rounded-2xl bg-home-raised/60" />
          <div className="h-14 animate-pulse rounded-2xl bg-home-raised/50" />
        </div>
      ) : visible.length === 0 ? (
        <div className="home-card-shadow flex flex-col items-center gap-3 rounded-2xl border border-home-border bg-home-panel px-6 py-14 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-home-accent-soft text-home-accent">
            {shopping ? <ShoppingBasket size={26} /> : <ListChecks size={26} />}
          </span>
          <h3 className="text-base font-black text-home-text">
            {query
              ? 'لا توجد نتائج مطابقة'
              : filter === 'pending'
                ? shopping
                  ? 'كل احتياجاتك مسجلة وتحت السيطرة'
                  : 'لا توجد مهام جاهزة معلقة'
                : 'لا توجد عناصر في هذا التصنيف'}
          </h3>
          <p className="max-w-xs text-xs text-home-muted">
            {query
              ? 'جرّب كلمة بحث أخرى أو غيّر التصنيف.'
              : 'استخدم خانة الإضافة السريعة بالأعلى لتسجيل مهمة جديدة فورًا.'}
          </p>
        </div>
      ) : (
        <ul className="home-card-shadow m-0 list-none divide-y divide-home-border overflow-hidden rounded-2xl border border-home-border bg-home-panel p-0">
          {visible.map(task => {
            const done = isHomeTaskDone(task, today);
            const parsed = shopping ? parseShoppingTitle(task.title) : { name: task.title, quantity: '' };
            const selectedForToday = !shopping && isItemSelectedForDay(dayPlan, buildTaskRefKey(task.id));
            const isOverdue = !done && !task.isSomeday && Boolean(task.dueDate && task.dueDate < today);

            return (
              <li
                key={task.id}
                className={`group flex items-start gap-3.5 px-4 py-3.5 transition-colors hover:bg-home-raised/45 ${
                  done ? 'bg-home-raised/25 opacity-70' : ''
                }`}
              >
                <button
                  type="button"
                  disabled={busy || !canEditTasks}
                  aria-label={(done ? 'إعادة فتح: ' : shopping ? 'تم شراء: ' : 'إكمال: ') + task.title}
                  onClick={() =>
                    void action(async () => {
                      if (isViewingShared && sharedData) {
                        await toggleSharedTask(sharedData.ownerUserId, task.id, !done);
                        if (user?.id) {
                          emitHomeCollabEvent(
                            {
                              actorUserId: user.id,
                              actorName,
                              kind: 'task_toggled',
                              title: 'مهمة مشتركة',
                              detail: !done
                                ? `أنجز المهمة «${task.title}» ✓`
                                : `أعاد فتح المهمة «${task.title}»`,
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
                        if (user?.id) {
                          emitHomeCollabEvent(
                            {
                              actorUserId: user.id,
                              actorName,
                              kind: 'task_toggled',
                              title: 'مهمة مشتركة',
                              detail: !done
                                ? `أنجز المهمة «${task.title}» ✓`
                                : `أعاد فتح المهمة «${task.title}»`,
                              entityType: 'task',
                              entityId: task.id,
                              targetRoute: '/home/tasks',
                              itemName: task.title,
                            },
                            user.id
                          );
                        }
                      }
                    })
                  }
                  className={`mt-0.5 grid size-5.5 shrink-0 place-items-center rounded-full border-2 transition-all ${
                    done
                      ? 'border-success-base bg-success-base text-on-accent'
                      : canEditTasks
                        ? 'border-border-strong text-transparent hover:scale-105 hover:border-success-base hover:bg-success-soft'
                        : 'cursor-not-allowed border-border-subtle text-transparent opacity-60'
                  }`}
                >
                  <Check size={12} strokeWidth={3} />
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3
                      className={`m-0 text-sm font-bold leading-snug ${
                        done ? 'text-home-muted line-through' : 'text-home-text'
                      }`}
                    >
                      {parsed.name}
                    </h3>
                    {parsed.quantity && (
                      <span className="rounded-lg bg-home-raised px-2 py-0.5 text-[11px] font-bold text-home-accent">
                        {parsed.quantity}
                      </span>
                    )}
                    {task.priority === 'high' && !done && (
                      <span className="rounded-full bg-rose-500/12 px-2 py-0.5 text-[10px] font-bold text-rose-500">
                        أولوية عالية
                      </span>
                    )}
                    {done && task.completedByUserId && (
                      <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        {currentUserId && task.completedByUserId === currentUserId
                          ? 'أنجزتها ✓'
                          : `أنجزها ${resolveUserName(task.completedByUserId)} ✓`}
                      </span>
                    )}
                    {!done && task.assignedUserId && (
                      <span className="rounded-full bg-sky-500/12 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                        مسندة لـ {resolveUserName(task.assignedUserId)}
                      </span>
                    )}
                  </div>

                  {task.description && (
                    <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-home-muted">
                      {task.description}
                    </p>
                  )}

                  {(task.estimatedMinutes || task.isSomeday || task.reviewDate || task.dueDate || task.scheduledTime) && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-home-muted">
                      {task.estimatedMinutes && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-home-raised px-2 py-0.5">
                          <Clock size={11} />
                          <span>{task.estimatedMinutes} د</span>
                        </span>
                      )}
                      {task.isSomeday && (
                        <span className="rounded-md bg-amber-500/14 px-2 py-0.5 text-amber-700 dark:text-amber-300">
                          لاحقًا / مؤجلة
                        </span>
                      )}
                      {task.reviewDate && (
                        <span className="rounded-md bg-home-raised px-2 py-0.5">
                          للمراجعة: {task.reviewDate === today ? 'اليوم' : task.reviewDate}
                        </span>
                      )}
                      {task.dueDate && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 ${
                            isOverdue
                              ? 'bg-rose-500/14 font-bold text-rose-600 dark:text-rose-300'
                              : 'bg-home-raised'
                          }`}
                        >
                          <Calendar size={11} />
                          <span>
                            {task.dueDate === today ? 'اليوم' : task.dueDate}
                            {isOverdue ? ' · متأخرة' : ''}
                          </span>
                        </span>
                      )}
                      {task.scheduledTime && (
                        <span className="rounded-md bg-home-raised px-2 py-0.5 tabular-nums">
                          {task.scheduledTime}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {!shopping && !done && !isViewingShared && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void toggleSelectForToday(task)}
                      className={`inline-flex h-8 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold transition-colors ${
                        selectedForToday
                          ? 'border-home-green-border bg-home-green-bg text-home-green-text'
                          : 'border-home-border bg-home-raised text-home-text hover:border-home-accent hover:text-home-accent'
                      }`}
                    >
                      {selectedForToday ? <Check size={12} /> : <CalendarPlus size={12} />}
                      <span className="hidden sm:inline">
                        {selectedForToday ? 'في يومي' : 'أضف ليومي'}
                      </span>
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
                        className="grid size-8.5 place-items-center rounded-xl text-home-muted transition-colors hover:bg-home-raised hover:text-home-accent"
                      >
                        <Share2 size={14} />
                      </button>
                    </Tooltip>
                  )}

                  {!isViewingShared && canEditTasks && (
                    <Tooltip title="تعديل">
                      <button
                        type="button"
                        aria-label={'تعديل ' + task.title}
                        onClick={() => {
                          setEditing(task);
                          setModal(true);
                        }}
                        className="grid size-8.5 place-items-center rounded-xl text-home-muted transition-colors hover:bg-home-raised hover:text-home-text"
                      >
                        <Pencil size={15} />
                      </button>
                    </Tooltip>
                  )}

                  {canEditTasks && (
                    <Popconfirm
                      title={`حذف «${task.title}»؟`}
                      okText="حذف"
                      cancelText="إلغاء"
                      okButtonProps={{ danger: true }}
                      onConfirm={() =>
                        void action(async () => {
                          if (isViewingShared && sharedData) {
                            await mutateSharedRow('life_tasks', task.id, 'delete', null);
                          } else {
                            await deleteTask(task.id);
                          }
                          message.success('تم حذف المهمة');
                        })
                      }
                    >
                      <Tooltip title="حذف">
                        <button
                          type="button"
                          aria-label={'حذف ' + task.title}
                          className="grid size-8.5 place-items-center rounded-xl text-home-muted transition-colors hover:bg-rose-500/10 hover:text-rose-500"
                        >
                          <Trash2 size={15} />
                        </button>
                      </Tooltip>
                    </Popconfirm>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <HomeTaskModal
        isOpen={modal}
        onClose={() => setModal(false)}
        onTaskSaved={() => setModal(false)}
        initialTask={editing}
        homeProjects={projects}
        defaultCategory={shopping ? 'shopping' : 'general'}
      />
    </section>
    </SharedSectionGate>
  );
}
