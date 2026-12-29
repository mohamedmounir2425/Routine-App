import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Flag,
  GitBranch,
  ListOrdered,
  Lock,
  Play,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import type { LifeProject, LifeSpaceId, LifeTask, TaskPriority } from '../../types';
import {
  computeExecutionQueue,
  countNewlyUnlockedAfterCompleting,
  isTaskActiveForQueue,
  type ExecutionBucket,
  type ExecutionQueueItem,
} from '../../shared/tasks/executionQueue';
import { formatSmartDueDateAr } from '../../shared/gantt/ganttMath';
import { toLocalDateStr } from '../../shared/calendar/calendarMath';

export interface ExecutionQueuePanelProps {
  tasks: LifeTask[];
  projects?: LifeProject[];
  title?: string;
  subtitle?: string;
  readOnly?: boolean;
  collapsible?: boolean;
  defaultCollapsed?: boolean;
  maxItemsPerTab?: number;
  hideWhenNoDependencies?: boolean;
  showProjectFilter?: boolean;
  showProjectBadge?: boolean;
  showSpaceBadge?: boolean;
  className?: string;
  onStartTask?: (task: LifeTask) => Promise<void> | void;
  onCompleteTask?: (task: LifeTask) => Promise<void> | void;
  onOpenTask?: (task: LifeTask) => void;
}

const SPACE_META: Record<LifeSpaceId, { label: string; className: string }> = {
  work: {
    label: 'العمل',
    className:
      'border-indigo-500/25 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
  },
  home: {
    label: 'المنزل',
    className:
      'border-teal-500/25 bg-teal-500/10 text-teal-700 dark:text-teal-300',
  },
  plans: {
    label: 'الخطط',
    className:
      'border-violet-500/25 bg-violet-500/10 text-violet-700 dark:text-violet-300',
  },
  worship: {
    label: 'العبادة',
    className:
      'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
  health: {
    label: 'الصحة',
    className:
      'border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300',
  },
  finance: {
    label: 'الماليات',
    className:
      'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
  marsa: {
    label: 'مِرسى',
    className:
      'border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  },
};

const PRIORITY_META: Record<
  TaskPriority,
  { label: string; iconClass: string; badgeClass: string }
> = {
  high: {
    label: 'عالية',
    iconClass: 'text-rose-500 fill-rose-500/20',
    badgeClass:
      'border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300',
  },
  medium: {
    label: 'متوسطة',
    iconClass: 'text-amber-500 fill-amber-500/20',
    badgeClass:
      'border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  },
  low: {
    label: 'منخفضة',
    iconClass: 'text-sky-500 fill-sky-500/15',
    badgeClass:
      'border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  },
};

interface BucketConfig {
  id: ExecutionBucket;
  label: string;
  emptyTitle: string;
  emptyHint: string;
  dotClass: string;
  activeTabClass: string;
  activeCountClass: string;
}

const BUCKET_CONFIGS: readonly BucketConfig[] = [
  {
    id: 'ready',
    label: 'جاهز الآن',
    emptyTitle: 'لا توجد مهام جاهزة الآن',
    emptyHint: 'أنجز إحدى المهام المانعة أو أضف مهام جديدة لتبدأ التنفيذ فوراً.',
    dotClass: 'bg-emerald-500',
    activeTabClass:
      'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 shadow-2xs',
    activeCountClass: 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-200',
  },
  {
    id: 'up_next',
    label: 'التالي',
    emptyTitle: 'لا توجد مهام تالية',
    emptyHint: 'تظهر هنا المهام المرتبطة بمهمة واحدة جاهزة أو قيد التنفيذ.',
    dotClass: 'bg-sky-500',
    activeTabClass:
      'border-sky-500/40 bg-sky-500/12 text-sky-700 dark:text-sky-300 shadow-2xs',
    activeCountClass: 'bg-sky-500/20 text-sky-800 dark:text-sky-200',
  },
  {
    id: 'blocked',
    label: 'موقوف',
    emptyTitle: 'ممتاز! لا توجد مهام موقوفة',
    emptyHint: 'لا توجد اختناقات متعددة أو حلقات اعتمادية تعيق تقدمك.',
    dotClass: 'bg-amber-500',
    activeTabClass:
      'border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300 shadow-2xs',
    activeCountClass: 'bg-amber-500/20 text-amber-800 dark:text-amber-200',
  },
];

export const ExecutionQueuePanel: React.FC<ExecutionQueuePanelProps> = ({
  tasks,
  projects = [],
  title = 'ترتيب التنفيذ',
  subtitle,
  readOnly = false,
  collapsible = false,
  defaultCollapsed = false,
  maxItemsPerTab,
  hideWhenNoDependencies = false,
  showProjectFilter = false,
  showProjectBadge = false,
  showSpaceBadge = false,
  className = '',
  onStartTask,
  onCompleteTask,
  onOpenTask,
}) => {
  const [activeBucket, setActiveBucket] = useState<ExecutionBucket>('ready');
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  const [expandedBuckets, setExpandedBuckets] = useState<Partial<Record<ExecutionBucket, boolean>>>({});
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);

  useEffect(() => {
    if (
      selectedProjectId !== 'all' &&
      !projects.some((project) => project.id === selectedProjectId)
    ) {
      setSelectedProjectId('all');
    }
  }, [projects, selectedProjectId]);

  const projectMap = useMemo(() => {
    const map = new Map<string, LifeProject>();
    for (const project of projects) {
      map.set(project.id, project);
    }
    return map;
  }, [projects]);

  const taskById = useMemo(() => {
    const map = new Map<string, LifeTask>();
    for (const task of tasks) {
      map.set(task.id, task);
    }
    return map;
  }, [tasks]);

  const projectActiveCounts = useMemo(() => {
    const counts = new Map<string, number>();
    let total = 0;
    for (const task of tasks) {
      if (!isTaskActiveForQueue(task)) continue;
      total += 1;
      if (task.projectId) {
        counts.set(task.projectId, (counts.get(task.projectId) ?? 0) + 1);
      }
    }
    return { counts, total };
  }, [tasks]);

  const fullQueue = useMemo(() => computeExecutionQueue(tasks), [tasks]);

  const queue = useMemo(() => {
    if (!showProjectFilter || selectedProjectId === 'all') return fullQueue;
    const inProject = (item: ExecutionQueueItem) =>
      item.task.projectId === selectedProjectId;
    const ready = fullQueue.ready.filter(inProject);
    const upNext = fullQueue.upNext.filter(inProject);
    const blocked = fullQueue.blocked.filter(inProject);
    return {
      ready,
      upNext,
      blocked,
      allActiveCount: ready.length + upNext.length + blocked.length,
      hasAnyDependencies: fullQueue.hasAnyDependencies,
      dependencyLinkedCount: fullQueue.dependencyLinkedCount,
    };
  }, [fullQueue, showProjectFilter, selectedProjectId]);

  const todayStr = useMemo(() => toLocalDateStr(new Date()), []);

  if (hideWhenNoDependencies && !fullQueue.hasAnyDependencies) {
    return null;
  }

  const countsByBucket: Record<ExecutionBucket, number> = {
    ready: queue.ready.length,
    up_next: queue.upNext.length,
    blocked: queue.blocked.length,
  };

  const itemsByBucket: Record<ExecutionBucket, ExecutionQueueItem[]> = {
    ready: queue.ready,
    up_next: queue.upNext,
    blocked: queue.blocked,
  };

  const currentConfig =
    BUCKET_CONFIGS.find((cfg) => cfg.id === activeBucket) ?? BUCKET_CONFIGS[0];
  const currentItems = itemsByBucket[activeBucket];
  const isExpanded = Boolean(expandedBuckets[activeBucket]);
  const hasTruncation =
    typeof maxItemsPerTab === 'number' &&
    maxItemsPerTab > 0 &&
    currentItems.length > maxItemsPerTab;
  const visibleItems =
    hasTruncation && !isExpanded ? currentItems.slice(0, maxItemsPerTab) : currentItems;
  const hiddenCount = hasTruncation ? currentItems.length - (maxItemsPerTab ?? 0) : 0;

  const canStart = !readOnly && Boolean(onStartTask);
  const canComplete = !readOnly && Boolean(onCompleteTask);

  const handleStart = async (item: ExecutionQueueItem) => {
    if (!onStartTask || readOnly || busyTaskId) return;
    setBusyTaskId(item.task.id);
    try {
      await onStartTask(item.task);
      toast.success(`بدأ تنفيذ «${item.task.title}»`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر بدء المهمة');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleComplete = async (item: ExecutionQueueItem) => {
    if (!onCompleteTask || readOnly || busyTaskId) return;
    setBusyTaskId(item.task.id);
    try {
      const unlocked = countNewlyUnlockedAfterCompleting(tasks, item.task.id);
      await onCompleteTask(item.task);
      if (unlocked > 0) {
        toast.success(
          `تم إنجاز «${item.task.title}» — أصبحت ${unlocked} ${
            unlocked === 1 ? 'مهمة' : 'مهام'
          } جاهزة للتنفيذ الآن`
        );
      } else {
        toast.success(`تم إنجاز «${item.task.title}»`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر إنجاز المهمة');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleOpenBlocker = (blockerId: string) => {
    if (!onOpenTask) return;
    const blockerTask = taskById.get(blockerId);
    if (blockerTask) onOpenTask(blockerTask);
  };

  return (
    <section
      dir="rtl"
      aria-label={title}
      className={`rounded-lg border border-border-default bg-bg-surface text-text-primary shadow-xs overflow-hidden ${className}`}
    >
      {/* Header */}
      <div className="flex flex-col gap-2 px-3 py-2.5 border-b border-border-default bg-bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="grid size-7 shrink-0 place-items-center rounded-md bg-space-primary/12 text-space-primary">
              <ListOrdered size={15} strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="m-0 text-xs font-extrabold text-text-primary truncate">
                  {title}
                </h3>
                {queue.allActiveCount > 0 && (
                  <span className="inline-flex items-center rounded-sm bg-bg-subtle border border-border-default px-1.5 py-0.5 text-[10px] font-bold text-text-secondary tabular-nums">
                    {queue.allActiveCount} نشطة
                  </span>
                )}
              </div>
              {subtitle && (
                <p className="m-0 mt-0.5 text-[10.5px] leading-snug text-text-muted">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {collapsed && (
              <div className="hidden sm:flex items-center gap-1 text-[10px] font-bold tabular-nums">
                <span className="inline-flex items-center gap-1 rounded-sm bg-emerald-500/12 px-1.5 py-0.5 text-emerald-700 dark:text-emerald-300">
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  {countsByBucket.ready}
                </span>
                <span className="inline-flex items-center gap-1 rounded-sm bg-sky-500/12 px-1.5 py-0.5 text-sky-700 dark:text-sky-300">
                  <span className="size-1.5 rounded-full bg-sky-500" />
                  {countsByBucket.up_next}
                </span>
                <span className="inline-flex items-center gap-1 rounded-sm bg-amber-500/12 px-1.5 py-0.5 text-amber-700 dark:text-amber-300">
                  <span className="size-1.5 rounded-full bg-amber-500" />
                  {countsByBucket.blocked}
                </span>
              </div>
            )}
            {collapsible && (
              <button
                type="button"
                onClick={() => setCollapsed((prev) => !prev)}
                aria-expanded={!collapsed}
                aria-label={collapsed ? 'إظهار ترتيب التنفيذ' : 'طي ترتيب التنفيذ'}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border-default bg-bg-subtle/60 text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary cursor-pointer"
              >
                {collapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
              </button>
            )}
          </div>
        </div>

        {/* Controls row when expanded */}
        {!collapsed && (
          <div className="flex flex-col gap-2">
            {/* 3 Bucket Tabs (crisp ClickUp segmented strip) */}
            <div
              role="tablist"
              aria-label="تصنيفات ترتيب التنفيذ"
              className="grid grid-cols-3 gap-1 p-1 rounded-md bg-bg-subtle/70 border border-border-default"
            >
              {BUCKET_CONFIGS.map((bucket) => {
                const isActive = activeBucket === bucket.id;
                const count = countsByBucket[bucket.id];
                return (
                  <button
                    key={bucket.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveBucket(bucket.id)}
                    className={`inline-flex h-8 md:h-7 items-center justify-center gap-1.5 rounded-sm border px-2 text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap min-w-0 ${
                      isActive
                        ? bucket.activeTabClass
                        : 'border-transparent bg-transparent text-text-secondary hover:bg-bg-surface/70 hover:text-text-primary'
                    }`}
                  >
                    <span className={`size-1.5 rounded-full shrink-0 ${bucket.dotClass}`} />
                    <span className="truncate">{bucket.label}</span>
                    <span
                      className={`inline-flex min-w-[18px] h-4 items-center justify-center rounded-sm px-1 text-[10px] font-bold tabular-nums shrink-0 ${
                        isActive
                          ? bucket.activeCountClass
                          : 'bg-bg-surface text-text-muted'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Optional Project Filter Chips (zero native <select>) */}
            {showProjectFilter && projects.length > 0 && (
              <div
                aria-label="تصفية حسب المشروع"
                className="flex items-center gap-1 overflow-x-auto pt-0.5 pb-0.5 [scrollbar-width:none]"
              >
                <button
                  type="button"
                  aria-pressed={selectedProjectId === 'all'}
                  onClick={() => setSelectedProjectId('all')}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-sm border px-2 py-0.5 text-[10.5px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    selectedProjectId === 'all'
                      ? 'border-space-primary bg-space-primary text-on-accent'
                      : 'border-border-default bg-bg-subtle/50 text-text-secondary hover:border-border-strong hover:text-text-primary'
                  }`}
                >
                  <span>الكل</span>
                  <span
                    className={`tabular-nums text-[9.5px] ${
                      selectedProjectId === 'all' ? 'opacity-90' : 'text-text-muted'
                    }`}
                  >
                    {projectActiveCounts.total}
                  </span>
                </button>
                {projects.map((project) => {
                  const count = projectActiveCounts.counts.get(project.id) ?? 0;
                  const active = selectedProjectId === project.id;
                  return (
                    <button
                      key={project.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedProjectId(project.id)}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-sm border px-2 py-0.5 text-[10.5px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'border-space-primary bg-space-primary text-on-accent'
                          : 'border-border-default bg-bg-subtle/50 text-text-secondary hover:border-border-strong hover:text-text-primary'
                      }`}
                    >
                      <span dir="auto" className="max-w-[140px] truncate">{project.title}</span>
                      <span
                        className={`tabular-nums text-[9.5px] ${
                          active ? 'opacity-90' : 'text-text-muted'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Body */}
      <AnimatePresence initial={false}>
        {!collapsed && (
          <motion.div
            key="queue-body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="overflow-hidden"
          >
            <div className="p-2.5 bg-bg-subtle/30">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`${activeBucket}:${selectedProjectId}`}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15, ease: 'easeOut' }}
                  role="tabpanel"
                  aria-label={currentConfig.label}
                  className="flex flex-col gap-1.5"
                >
                  {visibleItems.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border-default bg-bg-surface/70 px-4 py-6 text-center">
                      <span className="grid size-8 place-items-center rounded-md bg-bg-subtle text-text-muted">
                        <Sparkles size={15} />
                      </span>
                      <p className="m-0 text-xs font-bold text-text-primary">
                        {currentConfig.emptyTitle}
                      </p>
                      <p className="m-0 max-w-sm text-[11px] text-text-muted">
                        {currentConfig.emptyHint}
                      </p>
                    </div>
                  ) : (
                    visibleItems.map((item) => {
                      const task = item.task;
                      const project = task.projectId
                        ? projectMap.get(task.projectId)
                        : undefined;
                      const spaceMeta = SPACE_META[task.spaceId];
                      const priorityMeta = PRIORITY_META[task.priority] ?? PRIORITY_META.medium;
                      const dueInfo = formatSmartDueDateAr(task.dueDate, todayStr);
                      const isBusy = busyTaskId === task.id;

                      return (
                        <article
                          key={task.id}
                          className="group rounded-lg border border-border-default bg-bg-surface p-2.5 transition-colors hover:border-border-strong flex flex-col gap-2"
                        >
                          {/* Start side: status + title + badges + blocker chips */}
                          <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                            <div className="flex items-start gap-2 min-w-0">
                              {/* Status indicator dot */}
                              <span
                                className="mt-1.5 shrink-0 flex items-center"
                                aria-hidden="true"
                              >
                                {item.isInProgress ? (
                                  <span className="relative flex size-2">
                                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                                    <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
                                  </span>
                                ) : item.hasCycle ? (
                                  <span className="size-2 rounded-full bg-rose-500" />
                                ) : (
                                  <span
                                    className={`size-2 rounded-full ${currentConfig.dotClass}`}
                                  />
                                )}
                              </span>

                              <div className="min-w-0 flex-1 flex flex-wrap items-center gap-1.5">
                                {onOpenTask ? (
                                  <button
                                    type="button"
                                    dir="auto"
                                    onClick={() => onOpenTask(task)}
                                    className="text-start text-[12.5px] font-bold text-text-primary hover:text-space-primary transition-colors cursor-pointer break-words leading-snug"
                                  >
                                    {task.title}
                                  </button>
                                ) : (
                                  <span dir="auto" className="text-[12.5px] font-bold text-text-primary break-words leading-snug">
                                    {task.title}
                                  </span>
                                )}

                                {item.isInProgress && (
                                  <span className="inline-flex shrink-0 items-center gap-1 rounded-sm border border-emerald-500/30 bg-emerald-500/12 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-700 dark:text-emerald-300">
                                    <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                    <span>جاري الآن</span>
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Badges row */}
                            <div className="flex flex-wrap items-center gap-1 ps-4">
                              {showProjectBadge && project && (
                                <span className="inline-flex max-w-[150px] items-center rounded-sm border border-border-default bg-bg-subtle px-1.5 py-0.5 text-[10px] font-semibold text-text-secondary">
                                  <span dir="auto" className="truncate">{project.title}</span>
                                </span>
                              )}

                              {showSpaceBadge && spaceMeta && (
                                <span
                                  className={`inline-flex items-center rounded-sm border px-1.5 py-0.5 text-[10px] font-semibold ${spaceMeta.className}`}
                                >
                                  {spaceMeta.label}
                                </span>
                              )}

                              {item.isCritical && (
                                <span className="inline-flex items-center gap-1 rounded-sm border border-rose-500/30 bg-rose-500/10 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                                  <span>مسار حرج</span>
                                </span>
                              )}

                              {item.unblocksCount > 0 && (
                                <span className="inline-flex items-center gap-1 rounded-sm border border-space-primary/25 bg-space-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-space-primary tabular-nums">
                                  <GitBranch size={10} />
                                  <span>يفتح +{item.unblocksCount}</span>
                                </span>
                              )}

                              {item.hasCycle && (
                                <span className="inline-flex items-center gap-1 rounded-sm border border-rose-500/35 bg-rose-500/12 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                                  <AlertTriangle size={10} />
                                  <span>اعتمادية دائرية</span>
                                </span>
                              )}

                              <span
                                className={`inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[10px] font-semibold ${priorityMeta.badgeClass}`}
                              >
                                <Flag size={10} className={priorityMeta.iconClass} />
                                <span>{priorityMeta.label}</span>
                              </span>

                              {dueInfo.label && (
                                <span
                                  className={`inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                                    dueInfo.isOverdue
                                      ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                                      : dueInfo.isToday
                                      ? 'border-space-primary/30 bg-space-primary/10 text-space-primary'
                                      : 'border-border-default bg-bg-subtle text-text-secondary'
                                  }`}
                                >
                                  <Calendar size={10} />
                                  <span>{dueInfo.label}</span>
                                </span>
                              )}
                            </div>

                            {/* Blocker Chips for Up Next / Blocked */}
                            {item.blockers.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1 ps-4 pt-0.5">
                                {item.blockers.map((blocker) => {
                                  const canClickBlocker =
                                    Boolean(onOpenTask) && taskById.has(blocker.id);
                                  const chipClass = blocker.isInProgress
                                    ? 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300 hover:bg-sky-500/18'
                                    : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/18';

                                  if (canClickBlocker) {
                                    return (
                                      <button
                                        key={blocker.id}
                                        type="button"
                                        onClick={() => handleOpenBlocker(blocker.id)}
                                        className={`inline-flex max-w-full items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${chipClass}`}
                                        title={`فتح المهمة المانعة: ${blocker.title}`}
                                      >
                                        {blocker.isInProgress ? (
                                          <Clock size={10} className="shrink-0" />
                                        ) : (
                                          <Lock size={10} className="shrink-0" />
                                        )}
                                        <span dir="auto" className="truncate max-w-[190px]">
                                          بانتظار: {blocker.title}
                                        </span>
                                      </button>
                                    );
                                  }

                                  return (
                                    <span
                                      key={blocker.id}
                                      className={`inline-flex max-w-full items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[10px] font-semibold ${chipClass}`}
                                    >
                                      {blocker.isInProgress ? (
                                        <Clock size={10} className="shrink-0" />
                                      ) : (
                                        <Lock size={10} className="shrink-0" />
                                      )}
                                      <span dir="auto" className="truncate max-w-[190px]">
                                        بانتظار: {blocker.title}
                                      </span>
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          {/* End side: quick actions (hidden in readOnly mode) */}
                          {(canStart || canComplete) && (
                            <div className="flex shrink-0 items-center justify-end gap-1.5 pt-1 border-t border-border-default/60">
                              {canStart && !item.isInProgress && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleStart(item)}
                                  className="inline-flex h-8 md:h-7 items-center gap-1 rounded-md border border-border-default bg-bg-subtle px-2.5 text-[11px] font-bold text-text-primary transition-colors hover:border-space-primary/50 hover:bg-space-primary/10 hover:text-space-primary disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                >
                                  <Play size={11} />
                                  <span>بدء</span>
                                </button>
                              )}
                              {canComplete && (
                                <button
                                  type="button"
                                  data-preserve-white
                                  disabled={isBusy}
                                  onClick={() => void handleComplete(item)}
                                  className="inline-flex h-8 md:h-7 items-center gap-1 rounded-md bg-emerald-600 px-2.5 text-[11px] font-bold text-white text-on-accent shadow-2xs transition-colors hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                >
                                  <CheckCircle2 size={12} />
                                  <span>إنجاز</span>
                                </button>
                              )}
                            </div>
                          )}
                        </article>
                      );
                    })
                  )}

                  {/* Truncation toggle */}
                  {hasTruncation && (
                    <div className="pt-1 flex justify-center">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedBuckets((prev) => ({
                            ...prev,
                            [activeBucket]: !prev[activeBucket],
                          }))
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-border-default bg-bg-surface px-2.5 py-1 text-[11px] font-bold text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary cursor-pointer"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp size={13} />
                            <span>عرض أقل</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown size={13} />
                            <span>عرض الكل (+{hiddenCount})</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
