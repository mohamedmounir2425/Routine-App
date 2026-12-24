import React, { useState, useEffect, useMemo } from 'react';
import { App, Popconfirm, Tooltip } from 'antd';
import {
  Plus,
  Wrench,
  Trash2,
  Pencil,
  Calendar,
  AlertCircle,
  Sparkles,
  Check,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { LifeTask } from '../../../types';
import { getTasksBySpace, toggleTaskCompletion, deleteTask, saveTask } from '../../../db/taskQueries';
import { HomeMaintenanceModal, MaintenanceCategory } from './HomeMaintenanceModal';
import { getLocalDateString } from '../../../utils/dateUtils';
import { useSharedHome } from '../sharing/SharedHomeContext';
import { SharedSectionGate, ReadOnlyBanner } from '../sharing/SharedSectionGate';
import { emitHomeCollabEvent } from '../sharing/homeRealtimeService';
import { useAuth } from '../../../context/AuthContext';
import {
  MaintenanceDuotoneIcon,
  type MaintenanceIconCategory,
} from '../components/HomeDuotoneIcons';

const MAINTENANCE_PRESETS: Array<{
  cat: MaintenanceCategory;
  iconCat: MaintenanceIconCategory;
  title: string;
}> = [
  { cat: 'ac', iconCat: 'ac', title: 'تنظيف فلاتر التكييف وفحص التبريد' },
  { cat: 'plumbing', iconCat: 'plumbing', title: 'فحص خراطيم وتصريف الغسالة والأحواض' },
  { cat: 'plumbing', iconCat: 'general', title: 'تفقد سخان المياه وصمامات الأمان' },
  { cat: 'electrical', iconCat: 'electrical', title: 'فحص لوحة القواطع الكهربائية والإضاءات' },
  { cat: 'appliances', iconCat: 'appliances', title: 'تنظيف مكثف الثلاجة وجوانات الأبواب' },
  { cat: 'furniture', iconCat: 'furniture', title: 'تشحيم مفصلات الأبواب وتثبيت المقابض' },
];

function isMaintTask(t: LifeTask): boolean {
  return (
    t.taskCategory === 'maintenance' ||
    t.title.includes('صيانة') ||
    t.title.includes('تكييف') ||
    t.title.includes('سباكة') ||
    t.title.includes('كهرباء') ||
    t.title.includes('أجهزة') ||
    t.title.includes('فحص') ||
    t.title.startsWith('[')
  );
}

export const HomeMaintenanceView: React.FC = () => {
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

  const [localTasks, setLocalTasks] = useState<LifeTask[]>([]);
  const [localLoading, setLocalLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [showPresets, setShowPresets] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<LifeTask | null>(null);

  const todayStr = useMemo(() => getLocalDateString(), []);

  const loadTasks = async () => {
    setLocalLoading(true);
    try {
      const allTasks = await getTasksBySpace('home');
      setLocalTasks(allTasks.filter(isMaintTask));
    } catch (err) {
      console.error('Failed to load maintenance tasks:', err);
    } finally {
      setLocalLoading(false);
    }
  };

  useEffect(() => {
    void loadTasks();
  }, []);

  const tasks = useMemo(
    () => (isViewingShared ? (sharedData?.tasks ?? []).filter(isMaintTask) : localTasks),
    [isViewingShared, sharedData, localTasks]
  );
  const isLoading = isViewingShared ? loadingShared && !sharedData : localLoading;

  const handleQuickAddPreset = async (preset: (typeof MAINTENANCE_PRESETS)[0]) => {
    const newTask: LifeTask = {
      id: `task_maint_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      spaceId: 'home',
      title: `[صيانة] ${preset.title}`,
      priority: 'medium',
      dueDate: todayStr,
      isCompleted: false,
      sourceType: 'manual',
      createdAt: new Date().toISOString(),
    };
    await saveTask(newTask);
    message.success(`تمت جدولة «${preset.title}»`);
    await loadTasks();
  };

  const handleToggle = async (task: LifeTask) => {
    if (!canEditTasks) return;
    if (isViewingShared && sharedData) {
      await toggleSharedTask(sharedData.ownerUserId, task.id, !task.isCompleted);
      if (user?.id) {
        emitHomeCollabEvent(
          {
            actorUserId: user.id,
            actorName: currentActorName,
            kind: 'task_toggled',
            title: 'الصيانة الوقائية',
            detail: !task.isCompleted ? `أنجز صيانة «${task.title}» ✓` : `أعاد فتح «${task.title}»`,
            entityType: 'task',
            entityId: task.id,
            targetRoute: '/home/maintenance',
            itemName: task.title,
          },
          sharedData.ownerUserId
        );
      }
      return;
    }
    await toggleTaskCompletion(task.id, todayStr);
    await loadTasks();
  };

  const handleDelete = async (id: string) => {
    await deleteTask(id);
    message.success('تم حذف بند الصيانة');
    await loadTasks();
  };

  const filteredTasks = useMemo(() => {
    return tasks.filter(t => {
      if (activeFilter === 'all') return true;
      if (activeFilter === 'pending') return !t.isCompleted;
      if (activeFilter === 'completed') return t.isCompleted;
      if (activeFilter === 'ac') return t.title.includes('تكييف');
      if (activeFilter === 'plumbing')
        return t.title.includes('سباكة') || t.title.includes('مياه') || t.title.includes('سخان');
      if (activeFilter === 'electrical') return t.title.includes('كهرباء') || t.title.includes('إضاءة');
      if (activeFilter === 'appliances')
        return t.title.includes('أجهزة') || t.title.includes('ثلاجة') || t.title.includes('غسالة');
      return true;
    });
  }, [tasks, activeFilter]);

  const pendingCount = tasks.filter(t => !t.isCompleted).length;

  const presetsVisible = !isViewingShared && canEditTasks && (tasks.length === 0 || showPresets);

  return (
    <SharedSectionGate section="home_tasks" title="الصيانة الوقائية">
    <section className="flex min-w-0 flex-col gap-4.5 text-home-text" dir="rtl">
      {!canEditTasks && <ReadOnlyBanner sectionLabel="الصيانة الوقائية" />}

      {/* ================= 1. FILTER TABS + NEW BUTTON ================= */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1 overflow-x-auto rounded-xl bg-home-raised p-1 [scrollbar-width:none]">
          {(
            [
              { id: 'all', label: `الكل (${tasks.length})`, icon: null },
              { id: 'pending', label: `قيد المتابعة (${pendingCount})`, icon: null },
              { id: 'ac', label: 'التكييف', icon: 'ac' as const },
              { id: 'plumbing', label: 'السباكة', icon: 'plumbing' as const },
              { id: 'electrical', label: 'الكهرباء', icon: 'electrical' as const },
              { id: 'completed', label: `المنجزة (${tasks.filter(t => t.isCompleted).length})`, icon: null },
            ] as const
          ).map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFilter(tab.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                activeFilter === tab.id
                  ? 'bg-home-panel text-home-text shadow-xs'
                  : 'text-home-muted hover:text-home-text'
              }`}
            >
              {tab.icon && <MaintenanceDuotoneIcon category={tab.icon} size={14} />}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {!isViewingShared && canEditTasks && tasks.length > 0 && (
            <button
              type="button"
              onClick={() => setShowPresets(v => !v)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-home-border bg-home-panel px-3 text-xs font-bold text-home-muted transition-colors hover:border-home-accent hover:text-home-accent"
            >
              <Sparkles size={14} className="text-home-accent" />
              <span className="hidden sm:inline">أفكار مقترحة</span>
              {showPresets ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
          )}
          {!isViewingShared && canEditTasks && (
            <button
              type="button"
              onClick={() => {
                setEditingTask(null);
                setIsModalOpen(true);
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-home-button px-4 text-xs font-extrabold text-home-button-text shadow-xs transition-all hover:bg-home-button-hover active:scale-[0.98]"
            >
              <Plus size={16} strokeWidth={2.5} />
              <span>صيانة جديدة</span>
            </button>
          )}
        </div>
      </div>

      {/* ================= 2. COLLAPSIBLE PREVENTIVE MAINTENANCE PRESETS ================= */}
      {presetsVisible && (
        <div className="home-card-shadow rounded-2xl border border-home-border bg-home-panel p-4.5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-home-text">
              <Sparkles size={15} className="text-home-accent" />
              <span>صيانات وقائية مقترحة للبيت</span>
            </div>
            <span className="rounded-full bg-home-raised px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-home-muted">
              {pendingCount} قيد المتابعة
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {MAINTENANCE_PRESETS.map((p, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => void handleQuickAddPreset(p)}
                className="group flex items-start gap-2.5 rounded-xl border border-home-border bg-home-raised/55 p-3 text-start transition-all hover:border-home-accent/60 hover:bg-home-selection/60"
              >
                <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-home-panel shadow-2xs">
                  <MaintenanceDuotoneIcon category={p.iconCat} size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="line-clamp-2 text-xs font-bold leading-snug text-home-text transition-colors group-hover:text-home-accent">
                    {p.title}
                  </div>
                  <span className="mt-1 inline-block text-[10.5px] font-bold text-home-accent">
                    + جدولة الآن
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ================= 3. MAINTENANCE LIST ================= */}
      {isLoading ? (
        <div className="flex flex-col gap-2.5">
          <div className="h-16 animate-pulse rounded-2xl bg-home-raised/70" />
          <div className="h-16 animate-pulse rounded-2xl bg-home-raised/60" />
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="home-card-shadow flex flex-col items-center gap-3 rounded-2xl border border-home-border bg-home-panel px-6 py-14 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-amber-500/12 text-amber-500">
            <Wrench size={26} />
          </span>
          <h3 className="text-base font-black text-home-text">لا توجد أعمال صيانة في هذا التصنيف</h3>
          <p className="max-w-sm text-xs leading-relaxed text-home-muted">
            اختر أحد بنود الصيانة الوقائية المقترحة بالأعلى أو أضف موعد صيانة جديد لحماية أجهزة البيت.
          </p>
        </div>
      ) : (
        <ul className="home-card-shadow m-0 list-none divide-y divide-home-border overflow-hidden rounded-2xl border border-home-border bg-home-panel p-0">
          {filteredTasks.map(task => {
            const isOverdue = !task.isCompleted && Boolean(task.dueDate && task.dueDate < todayStr);
            return (
              <li
                key={task.id}
                className={`flex items-start justify-between gap-3.5 px-4 py-3.5 transition-colors hover:bg-home-raised/45 ${
                  task.isCompleted ? 'bg-home-raised/25 opacity-70' : ''
                }`}
              >
                <div className="flex min-w-0 flex-1 items-start gap-3.5">
                  <button
                    type="button"
                    disabled={!canEditTasks}
                    aria-label={'إتمام ' + task.title}
                    onClick={() => void handleToggle(task)}
                    className={`mt-0.5 grid size-5.5 shrink-0 place-items-center rounded-full border-2 transition-all ${
                      task.isCompleted
                        ? 'border-emerald-500 bg-emerald-500 text-white'
                        : canEditTasks
                          ? 'border-home-border-strong text-transparent hover:scale-105 hover:border-emerald-500 hover:bg-emerald-500/10'
                          : 'cursor-not-allowed border-home-border/50 text-transparent opacity-60'
                    }`}
                  >
                    <Check size={12} strokeWidth={3} />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-sm font-bold leading-snug ${
                          task.isCompleted ? 'text-home-muted line-through' : 'text-home-text'
                        }`}
                      >
                        {task.title}
                      </span>
                      {task.priority === 'high' && !task.isCompleted && (
                        <span className="rounded-full bg-rose-500/12 px-2 py-0.5 text-[10px] font-bold text-rose-500">
                          عاجلة
                        </span>
                      )}
                    </div>

                    {task.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-home-muted">{task.description}</p>
                    )}

                    {task.dueDate && (
                      <div className="mt-2 flex items-center gap-2 text-[11px] font-semibold">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 ${
                            isOverdue
                              ? 'bg-rose-500/14 font-bold text-rose-600 dark:text-rose-300'
                              : 'bg-home-raised text-home-muted'
                          }`}
                        >
                          {isOverdue ? <AlertCircle size={12} /> : <Calendar size={11} />}
                          <span>
                            {task.dueDate === todayStr ? 'اليوم' : task.dueDate}
                            {isOverdue ? ' · متأخرة' : ''}
                          </span>
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {!isViewingShared && canEditTasks && (
                  <div className="flex shrink-0 items-center gap-1">
                    <Tooltip title="تعديل">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTask(task);
                          setIsModalOpen(true);
                        }}
                        className="grid size-8.5 place-items-center rounded-xl text-home-muted transition-colors hover:bg-home-raised hover:text-home-text"
                      >
                        <Pencil size={15} />
                      </button>
                    </Tooltip>
                    <Popconfirm
                      title={`حذف «${task.title}»؟`}
                      okText="حذف"
                      cancelText="إلغاء"
                      okButtonProps={{ danger: true }}
                      onConfirm={() => void handleDelete(task.id)}
                    >
                      <Tooltip title="حذف">
                        <button
                          type="button"
                          className="grid size-8.5 place-items-center rounded-xl text-home-muted transition-colors hover:bg-rose-500/10 hover:text-rose-500"
                        >
                          <Trash2 size={15} />
                        </button>
                      </Tooltip>
                    </Popconfirm>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <HomeMaintenanceModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onMaintenanceSaved={() => void loadTasks()}
        initialTask={editingTask}
      />
    </section>
    </SharedSectionGate>
  );
};
