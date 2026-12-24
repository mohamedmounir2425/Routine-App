import React, { useState, useEffect, useMemo } from 'react';
import { App, Popconfirm, Tooltip } from 'antd';
import {
  Plus,
  Trash2,
  Pencil,
  Clock,
  Sun,
  Moon,
  Download,
  Check,
  Repeat,
} from 'lucide-react';
import { LifeTask } from '../../../types';
import { getTasksBySpace, saveTask, toggleTaskCompletion, deleteTask } from '../../../db/taskQueries';
import { HomeRoutineModal } from './HomeRoutineModal';
import { getLocalDateString } from '../../../utils/dateUtils';
import { useSharedHome } from '../sharing/SharedHomeContext';
import { SharedSectionGate, ReadOnlyBanner } from '../sharing/SharedSectionGate';
import { emitHomeCollabEvent } from '../sharing/homeRealtimeService';
import { useAuth } from '../../../context/AuthContext';

const DEFAULT_HOME_PRESETS = [
  { id: 'h1', title: 'تهوية المنزل وفتح النوافذ صباحاً', period: 'morning', time: '08:00' },
  { id: 'h2', title: 'ترتيب السرير ومكتب العمل', period: 'morning', time: '08:30' },
  { id: 'h3', title: 'سقي النباتات وتفقد إضاءات المنزل', period: 'morning', time: '09:00' },
  { id: 'h4', title: 'تنظيف المطبخ وتجهيز قهوة الصباح', period: 'morning', time: '09:30' },
  { id: 'h5', title: 'مراجعة قائمة مشتريات واحتياجات البيت', period: 'evening', time: '19:00' },
  { id: 'h6', title: 'إطفاء الشاشات والأجهزة الإلكترونية قبل النوم', period: 'evening', time: '22:30' },
];

type RoutineTab = 'all' | 'morning' | 'evening' | 'weekly';

export const HomeRoutinesView: React.FC = () => {
  const { message } = App.useApp();
  const { user } = useAuth();
  const {
    isViewingShared,
    sharedData,
    loadingShared,
    currentActorName,
    sectionPermission,
    toggleSharedTask,
  } = useSharedHome();
  const canEditTasks = !isViewingShared || sectionPermission('home_tasks') === 'edit';

  const [localRoutines, setLocalRoutines] = useState<LifeTask[]>([]);
  const [localLoading, setLocalLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<RoutineTab>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<LifeTask | null>(null);

  const todayStr = useMemo(() => getLocalDateString(), []);

  const loadRoutines = async () => {
    setLocalLoading(true);
    try {
      const allTasks = await getTasksBySpace('home');
      const recurringOnly = allTasks.filter(t => t.isRecurring);
      setLocalRoutines(recurringOnly);
    } catch (err) {
      console.error('Failed to load home routines:', err);
    } finally {
      setLocalLoading(false);
    }
  };

  useEffect(() => {
    void loadRoutines();
  }, []);

  const routines = useMemo(
    () => (isViewingShared ? (sharedData?.tasks ?? []).filter(t => t.isRecurring) : localRoutines),
    [isViewingShared, sharedData, localRoutines]
  );
  const isLoading = isViewingShared ? loadingShared && !sharedData : localLoading;

  const handleSeedPresets = async () => {
    for (const preset of DEFAULT_HOME_PRESETS) {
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
      await saveTask(newTask);
    }
    message.success('تمت إضافة 6 روتينات أساسية للبيت');
    await loadRoutines();
  };

  const handleToggle = async (routine: LifeTask) => {
    if (!canEditTasks) return;
    if (isViewingShared && sharedData) {
      const isDone =
        Array.isArray(routine.recurringCompletionDates) &&
        routine.recurringCompletionDates.includes(todayStr);
      await toggleSharedTask(sharedData.ownerUserId, routine.id, !isDone);
      if (user?.id) {
        emitHomeCollabEvent(
          {
            actorUserId: user.id,
            actorName: currentActorName,
            kind: 'task_toggled',
            title: 'الروتين المنزلي',
            detail: !isDone ? `أنجز روتين «${routine.title}» ✓` : `أعاد فتح روتين «${routine.title}»`,
            entityType: 'task',
            entityId: routine.id,
            targetRoute: '/home/routines',
            itemName: routine.title,
          },
          sharedData.ownerUserId
        );
      }
      return;
    }
    await toggleTaskCompletion(routine.id, todayStr);
    await loadRoutines();
  };

  const handleDelete = async (id: string) => {
    await deleteTask(id);
    message.success('تم حذف الروتين');
    await loadRoutines();
  };

  const filteredRoutines = useMemo(() => {
    return routines.filter(r => {
      if (activeTab === 'all') return true;
      if (activeTab === 'weekly') return r.recurrenceRule === 'weekly';

      const isMorning = r.title.includes('صباح') || (r.scheduledTime && r.scheduledTime < '12:00');
      const isEvening =
        r.title.includes('مساء') ||
        r.title.includes('نوم') ||
        (r.scheduledTime && r.scheduledTime >= '18:00');

      if (activeTab === 'morning') return isMorning || (!isEvening && r.recurrenceRule === 'daily');
      if (activeTab === 'evening') return isEvening;
      return true;
    });
  }, [routines, activeTab]);

  const completedTodayCount = useMemo(() => {
    return routines.filter(
      r => Array.isArray(r.recurringCompletionDates) && r.recurringCompletionDates.includes(todayStr)
    ).length;
  }, [routines, todayStr]);

  const progressPct = routines.length > 0 ? Math.round((completedTodayCount / routines.length) * 100) : 0;

  return (
    <SharedSectionGate section="home_tasks" title="الروتين المنزلي">
    <section className="flex min-w-0 flex-col gap-4.5 text-home-text" dir="rtl">
      {!canEditTasks && <ReadOnlyBanner sectionLabel="الروتين المنزلي" />}
      {/* ================= 1. DAILY ROUTINE PROGRESS CARD ================= */}
      <div className="home-card-shadow flex flex-col gap-3 rounded-2xl border border-home-border bg-home-panel p-4.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-violet-500/12 text-violet-600 dark:text-violet-400">
              <Repeat size={18} />
            </span>
            <div>
              <h2 className="text-[15px] font-black text-home-text leading-tight">إيقاع البيت اليومي</h2>
              <p className="mt-0.5 text-xs text-home-muted tabular-nums">
                {completedTodayCount} من {routines.length} روتين أُنجز اليوم
              </p>
            </div>
          </div>
          <span className="rounded-full bg-home-selection px-3 py-1 text-xs font-extrabold tabular-nums text-home-selection-text">
            {progressPct}%
          </span>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-home-raised">
          <div
            className="h-full rounded-full bg-gradient-to-l from-teal-400 to-emerald-500 transition-[width] duration-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* ================= 2. SEGMENTED TABS + CTA ================= */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1 overflow-x-auto rounded-xl bg-home-raised p-1 [scrollbar-width:none]">
          {(
            [
              { id: 'all' as const, label: `الكل (${routines.length})`, icon: null },
              { id: 'morning' as const, label: 'الصباحي', icon: <Sun size={13} className="text-amber-500" /> },
              { id: 'evening' as const, label: 'المسائي', icon: <Moon size={13} className="text-indigo-400" /> },
              { id: 'weekly' as const, label: 'الأسبوعي', icon: null },
            ] as const
          ).map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                activeTab === tab.id
                  ? 'bg-home-panel text-home-text shadow-xs'
                  : 'text-home-muted hover:text-home-text'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {canEditTasks && (
          <div className="flex items-center gap-2">
            {!isViewingShared && routines.length === 0 && (
              <button
                type="button"
                onClick={() => void handleSeedPresets()}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-home-border bg-home-panel px-3.5 text-xs font-bold text-home-accent transition-colors hover:border-home-accent"
              >
                <Download size={14} />
                <span>استيراد المقترحة</span>
              </button>
            )}
            {!isViewingShared && (
              <button
                type="button"
                onClick={() => {
                  setEditingRoutine(null);
                  setIsModalOpen(true);
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-home-button px-4 text-xs font-extrabold text-home-button-text shadow-xs transition-all hover:bg-home-button-hover active:scale-[0.98]"
              >
                <Plus size={16} strokeWidth={2.5} />
                <span>روتين جديد</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* ================= 3. ROUTINES GRID ================= */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="h-24 animate-pulse rounded-2xl bg-home-raised/70" />
          <div className="h-24 animate-pulse rounded-2xl bg-home-raised/60" />
        </div>
      ) : filteredRoutines.length === 0 ? (
        <div className="home-card-shadow flex flex-col items-center gap-3 rounded-2xl border border-home-border bg-home-panel px-6 py-14 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-violet-500/12 text-violet-500">
            <Repeat size={26} />
          </span>
          <h3 className="text-base font-black text-home-text">لا توجد روتينات منزلية مسجلة</h3>
          <p className="max-w-sm text-xs leading-relaxed text-home-muted">
            يمكنك استيراد الروتينات الأساسية للبيت (التهوية، الترتيب، سقي النباتات، المطبخ) بضغطة زر واحدة.
          </p>
          {!isViewingShared && canEditTasks && (
            <button
              type="button"
              onClick={() => void handleSeedPresets()}
              className="mt-1 inline-flex h-9.5 items-center gap-1.5 rounded-xl bg-home-button px-4 text-xs font-extrabold text-home-button-text shadow-xs transition-all hover:bg-home-button-hover"
            >
              <Download size={15} />
              <span>استيراد 6 روتينات أساسية</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {filteredRoutines.map(routine => {
            const isDone =
              Array.isArray(routine.recurringCompletionDates) &&
              routine.recurringCompletionDates.includes(todayStr);

            return (
              <div
                key={routine.id}
                className={`home-card-shadow group flex items-start justify-between gap-3 rounded-2xl border p-4 transition-all ${
                  isDone
                    ? 'border-home-green-border bg-home-green-bg/50'
                    : 'border-home-border bg-home-panel hover:border-home-accent/50'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <button
                    type="button"
                    disabled={!canEditTasks}
                    aria-label={'إتمام ' + routine.title}
                    onClick={() => void handleToggle(routine)}
                    className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border-2 transition-all ${
                      isDone
                        ? 'border-emerald-500 bg-emerald-500 text-white'
                        : canEditTasks
                          ? 'border-home-border-strong text-transparent hover:scale-105 hover:border-emerald-500 hover:bg-emerald-500/10'
                          : 'cursor-not-allowed border-home-border/50 text-transparent opacity-60'
                    }`}
                  >
                    <Check size={13} strokeWidth={3} />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-sm font-bold leading-snug ${
                        isDone ? 'text-home-muted line-through' : 'text-home-text'
                      }`}
                    >
                      {routine.title}
                    </div>

                    {routine.description && (
                      <p className="mt-1 line-clamp-1 text-xs text-home-muted">{routine.description}</p>
                    )}

                    <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] font-bold">
                      <span className="rounded-md bg-home-raised px-2 py-0.5 text-home-muted">
                        {routine.recurrenceRule === 'weekdays'
                          ? 'أيام العمل'
                          : routine.recurrenceRule === 'weekly'
                            ? 'أسبوعي'
                            : 'يومي'}
                      </span>

                      {routine.scheduledTime && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-home-accent-soft px-2 py-0.5 tabular-nums text-home-accent">
                          <Clock size={11} />
                          <span>{routine.scheduledTime}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {!isViewingShared && canEditTasks && (
                  <div className="flex shrink-0 items-center gap-0.5">
                    <Tooltip title="تعديل الروتين">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRoutine(routine);
                          setIsModalOpen(true);
                        }}
                        className="grid size-8 place-items-center rounded-xl text-home-muted transition-colors hover:bg-home-raised hover:text-home-text"
                      >
                        <Pencil size={14} />
                      </button>
                    </Tooltip>
                    <Popconfirm
                      title={`حذف روتين «${routine.title}»؟`}
                      okText="حذف"
                      cancelText="إلغاء"
                      okButtonProps={{ danger: true }}
                      onConfirm={() => void handleDelete(routine.id)}
                    >
                      <Tooltip title="حذف الروتين">
                        <button
                          type="button"
                          className="grid size-8 place-items-center rounded-xl text-home-muted transition-colors hover:bg-rose-500/10 hover:text-rose-500"
                        >
                          <Trash2 size={14} />
                        </button>
                      </Tooltip>
                    </Popconfirm>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <HomeRoutineModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onRoutineSaved={() => void loadRoutines()}
        initialRoutine={editingRoutine}
      />
    </section>
    </SharedSectionGate>
  );
};
