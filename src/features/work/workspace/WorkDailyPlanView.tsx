import React, { useEffect, useMemo, useState } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Flag,
  GripVertical,
  History,
  ListChecks,
  ListTree,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Search,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { cn } from '../../../lib/utils';
import type {
  LifeProject,
  LifeTask,
  WorkFolder,
  Workstream,
} from '../../../types';
import {
  CLICKUP_PRIORITY_MAP,
  formatElapsedTimer,
} from '../design/clickupTokens';
import { normalizeTaskStatus } from '../focus/focusEngine';
import {
  formatCompactDuration,
  type WorkDailyPlanItem,
  type WorkDailyPlanSnapshot,
} from './workDailyPlanEngine';
import {
  resolveStatusesForTask,
  type WorkCustomStatus,
  type WorkStatusConfigStore,
} from './workStatusConfig';
import { WorkTaskStatusSquare } from './WorkTaskCellControls';
import {
  buildProjectMap,
  buildWorkstreamMap,
  formatRelativeDueDate,
  getSubtaskStats,
  resolveTaskWorkstreamId,
  type WorkScope,
} from './workWorkspaceEngine';

export interface WorkDailyPlanViewProps {
  dir: 'ltr' | 'rtl';
  snapshot: WorkDailyPlanSnapshot;
  workdayCapacityMinutes: number;
  allWorkTasks: LifeTask[];
  projects: LifeProject[];
  folders: WorkFolder[];
  workstreams: Workstream[];
  statusStore: WorkStatusConfigStore;
  focusedTaskId: string | null;
  elapsedSeconds: number;
  searchQuery?: string;
  onSelectTask: (taskId: string) => void;
  onPatchTask: (taskId: string, patch: Partial<LifeTask>, promptWaiting?: boolean) => Promise<void>;
  onChangeTaskStatus: (taskId: string, status: WorkCustomStatus) => Promise<void>;
  onToggleFocus: (taskId: string) => Promise<void>;
  onOpenTaskMenu: (task: LifeTask, position: { x: number; y: number }) => void;
  onToggleTaskInDailyPlan: (taskId: string) => Promise<void>;
  onAddTasksToDailyPlan: (taskIds: string[]) => Promise<void>;
  onRemoveTaskFromDailyPlan: (taskId: string) => Promise<void>;
  onReorderDailyPlan: (orderedTaskIds: string[]) => Promise<void>;
  onDismissRollover: (taskIds: string[]) => void;
  onQuickCreateDailyTask: (title: string) => Promise<void>;
  onNavigateToOrigin: (scope: WorkScope) => void;
}

type DailyViewGrouping = 'manual' | 'workstream';

function formatReadableDate(dateStr: string, dir: 'ltr' | 'rtl'): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return dateStr;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  try {
    return date.toLocaleDateString(dir === 'rtl' ? 'ar-EG' : 'en-US', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
  } catch {
    return dateStr;
  }
}

function formatShortDate(dateStr: string, dir: 'ltr' | 'rtl'): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return dateStr;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  try {
    return date.toLocaleDateString(dir === 'rtl' ? 'ar-EG' : 'en-US', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  } catch {
    return dateStr;
  }
}

function buildOriginScope(item: {
  project?: LifeProject;
  workstream?: Workstream;
}): WorkScope | null {
  if (item.project) return { type: 'project', projectId: item.project.id };
  if (item.workstream) return { type: 'workstream', workstreamId: item.workstream.id };
  return null;
}

interface DailyTaskRowProps {
  item: WorkDailyPlanItem;
  dir: 'ltr' | 'rtl';
  orderNumber?: number;
  isFirst?: boolean;
  isLast?: boolean;
  dndEnabled: boolean;
  todayStr: string;
  projects: LifeProject[];
  folders: WorkFolder[];
  workstreams: Workstream[];
  statusStore: WorkStatusConfigStore;
  focusedTaskId: string | null;
  elapsedSeconds: number;
  onSelectTask: (taskId: string) => void;
  onPatchTask: (taskId: string, patch: Partial<LifeTask>, promptWaiting?: boolean) => Promise<void>;
  onChangeTaskStatus: (taskId: string, status: WorkCustomStatus) => Promise<void>;
  onToggleFocus: (taskId: string) => Promise<void>;
  onOpenTaskMenu: (task: LifeTask, position: { x: number; y: number }) => void;
  onRemoveTaskFromDailyPlan: (taskId: string) => Promise<void>;
  onMoveStep?: (delta: -1 | 1) => void;
  onNavigateToOrigin: (scope: WorkScope) => void;
}

const DailyTaskRow: React.FC<DailyTaskRowProps> = ({
  item,
  dir,
  orderNumber,
  isFirst = false,
  isLast = false,
  dndEnabled,
  todayStr,
  projects,
  folders,
  workstreams,
  statusStore,
  focusedTaskId,
  elapsedSeconds,
  onSelectTask,
  onPatchTask,
  onChangeTaskStatus,
  onToggleFocus,
  onOpenTaskMenu,
  onRemoveTaskFromDailyPlan,
  onMoveStep,
  onNavigateToOrigin,
}) => {
  const isRtl = dir === 'rtl';
  const task = item.task;
  const isDone = item.isDone;
  const isFocused = focusedTaskId === task.id;
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id, disabled: !dndEnabled });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const statusList = useMemo(
    () => resolveStatusesForTask(task, projects, folders, workstreams, statusStore),
    [task, projects, folders, workstreams, statusStore]
  );

  const subStats = getSubtaskStats(task);
  const relDue = formatRelativeDueDate(task.dueDate, dir, isDone, todayStr);
  const pMeta = task.priority ? CLICKUP_PRIORITY_MAP[task.priority] : null;
  const showPriorityFlag = Boolean(pMeta && task.priority !== 'medium');
  const estLabel =
    typeof task.estimatedMinutes === 'number' && task.estimatedMinutes > 0
      ? formatCompactDuration(task.estimatedMinutes, dir)
      : '';
  const originScope = buildOriginScope(item);
  const originColor = item.project?.color || item.workstream?.color || 'var(--cu-accent)';
  const originText =
    item.workstream && item.project
      ? `${item.workstream.name} › ${item.project.title}`
      : item.project?.title || item.workstream?.name || '';

  return (
    <div
      ref={setNodeRef}
      style={style}
      dir={dir}
      onContextMenu={(e) => {
        e.preventDefault();
        onOpenTaskMenu(task, { x: e.clientX, y: e.clientY });
      }}
      className={cn(
        'group flex items-start sm:items-center gap-2 px-2.5 sm:px-3 py-2.5 rounded-lg border transition-colors',
        isDragging
          ? 'z-30 bg-[var(--cu-bg-elevated)] border-[var(--cu-accent)] shadow-lg opacity-95'
          : isFocused
          ? 'bg-rose-50/45 dark:bg-rose-500/[0.06] border-rose-500/40'
          : 'bg-[var(--cu-bg-surface)] border-[var(--cu-border)] hover:border-[var(--cu-border-strong)] hover:bg-[var(--cu-bg-surface-hover)]/45'
      )}
    >
      {/* Left controls: drag handle + manual order number */}
      {dndEnabled && (
        <div className="flex items-center gap-1 shrink-0 pt-0.5 sm:pt-0">
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={isRtl ? 'سحب لإعادة الترتيب' : 'Drag to reorder'}
            title={isRtl ? 'اسحب لإعادة الترتيب' : 'Drag to reorder'}
            className="w-6 h-7 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-grab active:cursor-grabbing touch-none"
          >
            <GripVertical className="w-3.5 h-3.5" />
          </button>
          {typeof orderNumber === 'number' && (
            <span className="hidden sm:inline-flex w-5 h-5 rounded-full bg-[var(--cu-bg-app)] border border-[var(--cu-border)] items-center justify-center text-[10px] font-mono font-bold tabular-nums text-[var(--cu-text-muted)]">
              {orderNumber}
            </span>
          )}
        </div>
      )}

      {/* Per-task status square (resolves that task's original space/list statuses) */}
      <div className="shrink-0 pt-0.5 sm:pt-0">
        <WorkTaskStatusSquare
          task={task}
          dir={dir}
          statusList={statusList}
          taskStatusOverrides={statusStore.taskOverrides}
          onChangeTaskStatus={onChangeTaskStatus}
          onPatchTask={onPatchTask}
        />
      </div>

      {/* Main title + origin pill + metadata */}
      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <button
            type="button"
            dir="auto"
            onClick={() => onSelectTask(task.id)}
            className={cn(
              'text-start text-[13px] font-bold leading-snug cursor-pointer hover:text-[var(--cu-accent)] transition-colors break-words',
              isDone ? 'line-through text-[var(--cu-text-muted)]' : 'text-[var(--cu-text-primary)]'
            )}
          >
            {task.title}
          </button>

          {originText && (
            originScope ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onNavigateToOrigin(originScope);
                }}
                title={isRtl ? 'فتح المساحة / القائمة الأصلية' : 'Go to original Space / List'}
                className="inline-flex max-w-[200px] items-center gap-1 px-1.5 py-0.5 rounded-sm border border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:border-[var(--cu-accent)]/50 hover:text-[var(--cu-accent)] text-[10px] font-semibold text-[var(--cu-text-secondary)] cursor-pointer transition-colors"
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: originColor }}
                />
                <span dir="auto" className="truncate">{originText}</span>
              </button>
            ) : (
              <span className="inline-flex max-w-[200px] items-center gap-1 px-1.5 py-0.5 rounded-sm border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[10px] font-semibold text-[var(--cu-text-secondary)]">
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: originColor }}
                />
                <span dir="auto" className="truncate">{originText}</span>
              </span>
            )
          )}
        </div>

        {/* Metadata chips */}
        {(showPriorityFlag || subStats.total > 0 || relDue.label || estLabel) && (
          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
            {showPriorityFlag && pMeta && (
              <span
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border border-[var(--cu-border)] bg-[var(--cu-bg-app)] font-semibold"
                style={{ color: pMeta.color }}
              >
                <Flag className="w-2.5 h-2.5 fill-current" />
                <span>{isRtl ? pMeta.labelAr : pMeta.labelEn}</span>
              </span>
            )}

            {subStats.total > 0 && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-muted)] font-semibold tabular-nums">
                <ListTree className="w-2.5 h-2.5" />
                <span>{subStats.completed}/{subStats.total}</span>
              </span>
            )}

            {relDue.label && (
              <span
                className={cn(
                  'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border font-semibold tabular-nums',
                  relDue.tone === 'overdue'
                    ? 'border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                    : relDue.tone === 'today'
                    ? 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)]'
                )}
              >
                <Calendar className="w-2.5 h-2.5" />
                <span>{relDue.label}</span>
              </span>
            )}

            {estLabel && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] font-mono font-semibold tabular-nums">
                <Clock className="w-2.5 h-2.5 text-[var(--cu-text-muted)]" />
                <span>{estLabel}</span>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-1 shrink-0 pt-0.5 sm:pt-0">
        {dndEnabled && onMoveStep && (
          <div className="hidden md:flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
            <button
              type="button"
              disabled={isFirst}
              onClick={() => onMoveStep(-1)}
              aria-label={isRtl ? 'تحريك لأعلى' : 'Move up'}
              title={isRtl ? 'تحريك لأعلى' : 'Move up'}
              className="w-6 h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] disabled:opacity-30 cursor-pointer"
            >
              <ArrowUp className="w-3 h-3" />
            </button>
            <button
              type="button"
              disabled={isLast}
              onClick={() => onMoveStep(1)}
              aria-label={isRtl ? 'تحريك لأسفل' : 'Move down'}
              title={isRtl ? 'تحريك لأسفل' : 'Move down'}
              className="w-6 h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] disabled:opacity-30 cursor-pointer"
            >
              <ArrowDown className="w-3 h-3" />
            </button>
          </div>
        )}

        {!isDone && (
          <button
            type="button"
            onClick={() => void onToggleFocus(task.id)}
            aria-label={
              isFocused
                ? isRtl ? 'إيقاف المؤقت' : 'Pause timer'
                : isRtl ? 'بدء التركيز' : 'Start focus'
            }
            title={
              isFocused
                ? isRtl ? 'إيقاف المؤقت' : 'Pause timer'
                : isRtl ? 'بدء التركيز' : 'Start focus'
            }
            className={cn(
              'min-h-8 md:min-h-7 h-7 rounded-full border inline-flex items-center gap-1 text-[10.5px] font-mono font-extrabold shrink-0 cursor-pointer transition-all',
              isFocused
                ? 'ps-2 pe-1 bg-rose-50 dark:bg-rose-500/15 border-rose-500/45 text-rose-600 dark:text-rose-300 shadow-xs'
                : 'px-2 rounded-md border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-status-done)] hover:border-[var(--cu-status-done)]/40'
            )}
          >
            {isFocused ? (
              <>
                <span className="relative flex h-1.5 w-1.5 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-rose-500" />
                </span>
                <span className="tabular-nums">{formatElapsedTimer(elapsedSeconds)}</span>
                <span className="w-4 h-4 rounded-full bg-rose-500 text-white inline-flex items-center justify-center shrink-0">
                  <Pause className="w-2.5 h-2.5 fill-current" />
                </span>
              </>
            ) : (
              <Play className="w-3 h-3" />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => void onRemoveTaskFromDailyPlan(task.id)}
          aria-label={isRtl ? 'إزالة من قائمة اليوم' : "Remove from Today's List"}
          title={isRtl ? 'إزالة من قائمة اليوم (تبقى في مساحتها)' : 'Remove from Today (keeps task in its Space)'}
          className="min-w-8 min-h-8 md:min-w-7 md:min-h-7 md:w-7 md:h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-500/10 cursor-pointer transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            onOpenTaskMenu(task, { x: rect.left, y: rect.bottom + 4 });
          }}
          aria-label={isRtl ? 'خيارات المهمة' : 'Task options'}
          className="min-w-8 min-h-8 md:min-w-7 md:min-h-7 md:w-7 md:h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer transition-colors"
        >
          <MoreHorizontal className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

export const WorkDailyPlanView: React.FC<WorkDailyPlanViewProps> = ({
  dir,
  snapshot,
  workdayCapacityMinutes,
  allWorkTasks,
  projects,
  folders,
  workstreams,
  statusStore,
  focusedTaskId,
  elapsedSeconds,
  searchQuery = '',
  onSelectTask,
  onPatchTask,
  onChangeTaskStatus,
  onToggleFocus,
  onOpenTaskMenu,
  onToggleTaskInDailyPlan,
  onAddTasksToDailyPlan,
  onRemoveTaskFromDailyPlan,
  onReorderDailyPlan,
  onDismissRollover,
  onQuickCreateDailyTask,
  onNavigateToOrigin,
}) => {
  const isRtl = dir === 'rtl';
  const [grouping, setGrouping] = useState<DailyViewGrouping>('manual');
  const [completedExpanded, setCompletedExpanded] = useState<boolean>(
    snapshot.activeItems.length === 0 && snapshot.completedItems.length > 0
  );
  const [dueExpanded, setDueExpanded] = useState<boolean>(snapshot.activeItems.length === 0);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickBusy, setQuickBusy] = useState(false);

  // Morning Picker modal state
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerWsFilter, setPickerWsFilter] = useState<string>('all');

  useEffect(() => {
    if (snapshot.activeItems.length === 0 && snapshot.completedItems.length > 0) {
      setCompletedExpanded(true);
    }
  }, [snapshot.activeItems.length, snapshot.completedItems.length]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleActiveItems = useMemo(
    () =>
      normalizedQuery
        ? snapshot.activeItems.filter(
            (i) =>
              i.task.title.toLowerCase().includes(normalizedQuery) ||
              (i.project?.title ?? '').toLowerCase().includes(normalizedQuery) ||
              (i.workstream?.name ?? '').toLowerCase().includes(normalizedQuery)
          )
        : snapshot.activeItems,
    [snapshot.activeItems, normalizedQuery]
  );

  const visibleCompletedItems = useMemo(
    () =>
      normalizedQuery
        ? snapshot.completedItems.filter(
            (i) =>
              i.task.title.toLowerCase().includes(normalizedQuery) ||
              (i.project?.title ?? '').toLowerCase().includes(normalizedQuery) ||
              (i.workstream?.name ?? '').toLowerCase().includes(normalizedQuery)
          )
        : snapshot.completedItems,
    [snapshot.completedItems, normalizedQuery]
  );

  const activeIds = useMemo(
    () => visibleActiveItems.map((i) => i.task.id),
    [visibleActiveItems]
  );

  const dndEnabled = grouping === 'manual' && !normalizedQuery && visibleActiveItems.length > 1;

  const groupedByWorkstream = useMemo(() => {
    const map = new Map<
      string,
      { id: string; label: string; color: string; items: WorkDailyPlanItem[] }
    >();
    for (const item of visibleActiveItems) {
      const key = item.workstream?.id ?? '__unassigned__';
      const existing = map.get(key);
      if (existing) {
        existing.items.push(item);
      } else {
        map.set(key, {
          id: key,
          label: item.workstream?.name ?? (isRtl ? 'بدون مساحة' : 'No Space'),
          color: item.workstream?.color ?? '#64748b',
          items: [item],
        });
      }
    }
    return [...map.values()];
  }, [visibleActiveItems, isRtl]);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = activeIds.indexOf(String(active.id));
    const newIndex = activeIds.indexOf(String(over.id));
    if (oldIndex < 0 || newIndex < 0) return;
    const nextOrder = arrayMove(activeIds, oldIndex, newIndex);
    void onReorderDailyPlan(nextOrder);
  };

  const handleMoveStep = (taskId: string, delta: -1 | 1) => {
    const allActiveIds = snapshot.activeItems.map((i) => i.task.id);
    const idx = allActiveIds.indexOf(taskId);
    const targetIdx = idx + delta;
    if (idx < 0 || targetIdx < 0 || targetIdx >= allActiveIds.length) return;
    const nextOrder = arrayMove(allActiveIds, idx, targetIdx);
    void onReorderDailyPlan(nextOrder);
  };

  const handleQuickAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed || quickBusy) return;
    setQuickBusy(true);
    try {
      await onQuickCreateDailyTask(trimmed);
      setQuickTitle('');
    } finally {
      setQuickBusy(false);
    }
  };

  // Progress & budget math
  const progressPercent =
    snapshot.totalCount > 0
      ? Math.round((snapshot.completedCount / snapshot.totalCount) * 100)
      : 0;
  const isOverCapacity =
    workdayCapacityMinutes > 0 && snapshot.activeEstimatedMinutes > workdayCapacityMinutes;
  const estActiveLabel = formatCompactDuration(snapshot.activeEstimatedMinutes, dir);
  const capLabel = formatCompactDuration(workdayCapacityMinutes, dir);
  const trackedLabel = formatCompactDuration(snapshot.totalTrackedMinutes, dir);

  // Morning Picker data
  const projectMap = useMemo(() => buildProjectMap(projects), [projects]);
  const workstreamMap = useMemo(() => buildWorkstreamMap(workstreams), [workstreams]);
  const activeWorkstreamsList = useMemo(
    () => workstreams.filter((w) => !w.isArchived),
    [workstreams]
  );

  const pickerGroups = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    const openTasks = allWorkTasks.filter((t) => {
      if (t.spaceId !== 'work' || t.isArchived) return false;
      if (t.calendarItemType === 'event' || t.calendarItemType === 'reminder') return false;
      if (normalizeTaskStatus(t) === 'DONE') return false;
      const wsId = resolveTaskWorkstreamId(t, projectMap) ?? '__unassigned__';
      if (pickerWsFilter !== 'all' && wsId !== pickerWsFilter) return false;
      if (q) {
        const projTitle = t.projectId ? projectMap.get(t.projectId)?.title ?? '' : '';
        const wsName = wsId !== '__unassigned__' ? workstreamMap.get(wsId)?.name ?? '' : '';
        if (
          !t.title.toLowerCase().includes(q) &&
          !projTitle.toLowerCase().includes(q) &&
          !wsName.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });

    const byWs = new Map<
      string,
      {
        id: string;
        name: string;
        color: string;
        projects: Map<string, { id: string; title: string; tasks: LifeTask[] }>;
      }
    >();

    for (const task of openTasks) {
      const wsId = resolveTaskWorkstreamId(task, projectMap) ?? '__unassigned__';
      const ws = wsId !== '__unassigned__' ? workstreamMap.get(wsId) : undefined;
      let wsGroup = byWs.get(wsId);
      if (!wsGroup) {
        wsGroup = {
          id: wsId,
          name: ws?.name ?? (isRtl ? 'بدون مساحة' : 'No Space'),
          color: ws?.color ?? '#64748b',
          projects: new Map(),
        };
        byWs.set(wsId, wsGroup);
      }
      const projId = task.projectId ?? '__direct__';
      const proj = task.projectId ? projectMap.get(task.projectId) : undefined;
      let projGroup = wsGroup.projects.get(projId);
      if (!projGroup) {
        projGroup = {
          id: projId,
          title: proj?.title ?? (isRtl ? 'مهام عامة' : 'Direct tasks'),
          tasks: [],
        };
        wsGroup.projects.set(projId, projGroup);
      }
      projGroup.tasks.push(task);
    }

    return [...byWs.values()].map((ws) => ({
      ...ws,
      projects: [...ws.projects.values()].map((p) => ({
        ...p,
        tasks: p.tasks.sort((a, b) => {
          const aDue = a.dueDate ?? '9999-99-99';
          const bDue = b.dueDate ?? '9999-99-99';
          if (aDue !== bDue) return aDue.localeCompare(bDue);
          return a.title.localeCompare(b.title);
        }),
      })),
    }));
  }, [allWorkTasks, projectMap, workstreamMap, pickerWsFilter, pickerQuery, isRtl]);

  return (
    <div dir={dir} className="flex-1 min-h-0 overflow-y-auto bg-[var(--cu-bg-app)]">
      <div className="max-w-4xl mx-auto px-3 sm:px-5 py-4 sm:py-5 space-y-4 pb-20">
        {/* Top Cockpit Header Card */}
        <section className="rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] shadow-xs p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Sun className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h1 className="m-0 text-base sm:text-lg font-extrabold text-[var(--cu-text-primary)] leading-tight truncate">
                  {isRtl ? 'قائمة اليوم' : "Today's List"}
                </h1>
                <p className="m-0 text-xs font-medium text-[var(--cu-text-muted)]">
                  {formatReadableDate(snapshot.todayStr, dir)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* View mode segmented toggle */}
              <div
                role="tablist"
                aria-label={isRtl ? 'طريقة عرض قائمة اليوم' : 'Daily list view mode'}
                className="inline-flex items-center p-0.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={grouping === 'manual'}
                  onClick={() => setGrouping('manual')}
                  className={cn(
                    'min-h-8 md:min-h-7 px-2.5 rounded-md text-[11px] font-bold cursor-pointer transition-colors',
                    grouping === 'manual'
                      ? 'bg-[var(--cu-bg-surface)] text-[var(--cu-text-primary)] shadow-xs'
                      : 'text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)]'
                  )}
                >
                  {isRtl ? 'ترتيب يدوي' : 'Manual order'}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={grouping === 'workstream'}
                  onClick={() => setGrouping('workstream')}
                  className={cn(
                    'min-h-8 md:min-h-7 px-2.5 rounded-md text-[11px] font-bold cursor-pointer transition-colors',
                    grouping === 'workstream'
                      ? 'bg-[var(--cu-bg-surface)] text-[var(--cu-text-primary)] shadow-xs'
                      : 'text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)]'
                  )}
                >
                  {isRtl ? 'حسب المساحة' : 'By Space'}
                </button>
              </div>

              <button
                type="button"
                data-preserve-white
                onClick={() => setPickerOpen(true)}
                className="min-h-9 md:min-h-8 px-3 rounded-lg bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-on-accent text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
              >
                <ListChecks className="w-3.5 h-3.5" />
                <span>{isRtl ? 'التقاط من مساحاتك' : 'Pick from Spaces'}</span>
              </button>
            </div>
          </div>

          {/* Metrics & Progress bar */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] font-bold text-[var(--cu-text-primary)] tabular-nums">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                <span>
                  {isRtl
                    ? `منجز ${snapshot.completedCount} من ${snapshot.totalCount}`
                    : `${snapshot.completedCount} of ${snapshot.totalCount} done`}
                </span>
              </span>

              <span
                className={cn(
                  'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border font-bold tabular-nums',
                  isOverCapacity
                    ? 'border-amber-500/45 bg-amber-500/12 text-amber-700 dark:text-amber-300'
                    : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)]'
                )}
              >
                {isOverCapacity ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                ) : (
                  <Clock className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" />
                )}
                <span>
                  {isRtl
                    ? `الوقت المتوقع: ${estActiveLabel || '0د'}${capLabel ? ` / ${capLabel}` : ''}`
                    : `Planned: ${estActiveLabel || '0m'}${capLabel ? ` / ${capLabel}` : ''}`}
                </span>
              </span>

              {trackedLabel && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-mono font-bold tabular-nums">
                  <span>{isRtl ? `مسجّل: ${trackedLabel}` : `Tracked: ${trackedLabel}`}</span>
                </span>
              )}
            </div>

            {snapshot.totalCount > 0 && (
              <div className="h-1.5 w-full rounded-full bg-[var(--cu-bg-app)] overflow-hidden border border-[var(--cu-border)]/60">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            )}
          </div>
        </section>

        {/* Active Daily Tasks */}
        <section className="space-y-2">
          {snapshot.activeItems.length === 0 && snapshot.completedItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)] px-5 py-9 text-center space-y-3">
              <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/25 text-amber-500 flex items-center justify-center mx-auto">
                <Sun className="w-6 h-6" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h2 className="m-0 text-sm font-extrabold text-[var(--cu-text-primary)]">
                  {isRtl ? 'قائمة يومك فاضية وجاهزة للتخطيط' : "Your daily list is clean and ready"}
                </h2>
                <p className="m-0 text-xs text-[var(--cu-text-muted)] leading-relaxed">
                  {isRtl
                    ? 'اختَر المهام اللي ناوي تنجزها النهارده من مساحاتك — المهام هتفضل في مكانها الأصلي ومش هتغيّر تاريخ استحقاقها.'
                    : 'Pick the tasks you plan to finish today from your Spaces. Tasks stay in their original Space and keep their due dates.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  data-preserve-white
                  onClick={() => setPickerOpen(true)}
                  className="min-h-10 md:min-h-9 px-4 rounded-lg bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-on-accent text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
                >
                  <ListChecks className="w-4 h-4" />
                  <span>{isRtl ? 'التقاط من مساحاتك' : 'Pick from Spaces'}</span>
                </button>
                {snapshot.rolloverTasks.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      void onAddTasksToDailyPlan(snapshot.rolloverTasks.map((r) => r.task.id))
                    }
                    className="min-h-10 md:min-h-9 px-4 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/18 text-amber-700 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <History className="w-4 h-4" />
                    <span>
                      {isRtl
                        ? `ترحيل مهام الأمس (+${snapshot.rolloverTasks.length})`
                        : `Roll over previous (+${snapshot.rolloverTasks.length})`}
                    </span>
                  </button>
                )}
              </div>
            </div>
          ) : grouping === 'manual' ? (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext items={activeIds} strategy={verticalListSortingStrategy}>
                <div className="space-y-1.5">
                  {visibleActiveItems.map((item, idx) => (
                    <DailyTaskRow
                      key={item.task.id}
                      item={item}
                      dir={dir}
                      orderNumber={idx + 1}
                      isFirst={idx === 0}
                      isLast={idx === visibleActiveItems.length - 1}
                      dndEnabled={dndEnabled}
                      todayStr={snapshot.todayStr}
                      projects={projects}
                      folders={folders}
                      workstreams={workstreams}
                      statusStore={statusStore}
                      focusedTaskId={focusedTaskId}
                      elapsedSeconds={elapsedSeconds}
                      onSelectTask={onSelectTask}
                      onPatchTask={onPatchTask}
                      onChangeTaskStatus={onChangeTaskStatus}
                      onToggleFocus={onToggleFocus}
                      onOpenTaskMenu={onOpenTaskMenu}
                      onRemoveTaskFromDailyPlan={onRemoveTaskFromDailyPlan}
                      onMoveStep={(delta) => handleMoveStep(item.task.id, delta)}
                      onNavigateToOrigin={onNavigateToOrigin}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          ) : (
            <div className="space-y-3">
              {groupedByWorkstream.map((group) => (
                <div key={group.id} className="space-y-1.5">
                  <div className="flex items-center gap-2 px-1">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: group.color }}
                    />
                    <span dir="auto" className="text-xs font-extrabold text-[var(--cu-text-primary)]">
                      {group.label}
                    </span>
                    <span className="text-[10.5px] font-mono text-[var(--cu-text-muted)] tabular-nums">
                      ({group.items.length})
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {group.items.map((item) => (
                      <DailyTaskRow
                        key={item.task.id}
                        item={item}
                        dir={dir}
                        dndEnabled={false}
                        todayStr={snapshot.todayStr}
                        projects={projects}
                        folders={folders}
                        workstreams={workstreams}
                        statusStore={statusStore}
                        focusedTaskId={focusedTaskId}
                        elapsedSeconds={elapsedSeconds}
                        onSelectTask={onSelectTask}
                        onPatchTask={onPatchTask}
                        onChangeTaskStatus={onChangeTaskStatus}
                        onToggleFocus={onToggleFocus}
                        onOpenTaskMenu={onOpenTaskMenu}
                        onRemoveTaskFromDailyPlan={onRemoveTaskFromDailyPlan}
                        onNavigateToOrigin={onNavigateToOrigin}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Inline quick add */}
          <form
            onSubmit={(e) => void handleQuickAddSubmit(e)}
            className="flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)]/70 focus-within:border-[var(--cu-accent)] focus-within:bg-[var(--cu-bg-surface)] transition-colors"
          >
            <Plus className="w-4 h-4 text-[var(--cu-text-muted)] shrink-0" />
            <input
              type="text"
              dir="auto"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              disabled={quickBusy}
              placeholder={
                isRtl
                  ? 'أضف مهمة جديدة لقائمة اليوم واضغط Enter...'
                  : "Add a new task to Today's List and press Enter..."
              }
              className="flex-1 min-w-0 bg-transparent text-xs sm:text-[13px] font-medium text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none"
            />
            {quickTitle.trim() && (
              <button
                type="submit"
                disabled={quickBusy}
                className="min-h-7 px-2.5 rounded-md bg-[var(--cu-accent)] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
              >
                {isRtl ? 'إضافة' : 'Add'}
              </button>
            )}
          </form>
        </section>

        {/* Collapsible Completed Today Section */}
        {visibleCompletedItems.length > 0 && (
          <section className="rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] overflow-hidden">
            <button
              type="button"
              onClick={() => setCompletedExpanded((prev) => !prev)}
              className="w-full min-h-10 px-3 py-2 flex items-center justify-between gap-2 text-start hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
            >
              <span className="flex items-center gap-2 text-xs font-extrabold text-[var(--cu-text-secondary)]">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <span>
                  {isRtl ? 'تم إنجازه اليوم' : 'Completed today'}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[10px] font-mono tabular-nums">
                  {visibleCompletedItems.length}
                </span>
              </span>
              {completedExpanded ? (
                <ChevronUp className="w-4 h-4 text-[var(--cu-text-muted)]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[var(--cu-text-muted)]" />
              )}
            </button>

            {completedExpanded && (
              <div className="p-2.5 pt-0 space-y-1.5 border-t border-[var(--cu-border)]/70">
                <div className="pt-2 space-y-1.5">
                  {visibleCompletedItems.map((item) => (
                    <DailyTaskRow
                      key={item.task.id}
                      item={item}
                      dir={dir}
                      dndEnabled={false}
                      todayStr={snapshot.todayStr}
                      projects={projects}
                      folders={folders}
                      workstreams={workstreams}
                      statusStore={statusStore}
                      focusedTaskId={focusedTaskId}
                      elapsedSeconds={elapsedSeconds}
                      onSelectTask={onSelectTask}
                      onPatchTask={onPatchTask}
                      onChangeTaskStatus={onChangeTaskStatus}
                      onToggleFocus={onToggleFocus}
                      onOpenTaskMenu={onOpenTaskMenu}
                      onRemoveTaskFromDailyPlan={onRemoveTaskFromDailyPlan}
                      onNavigateToOrigin={onNavigateToOrigin}
                    />
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Smart Suggestion 1: Rollover from Previous DayPlan */}
        {snapshot.rolloverTasks.length > 0 && (
          <section className="rounded-xl border border-amber-500/35 bg-amber-500/[0.06] overflow-hidden">
            <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/20">
              <div className="flex items-center gap-2 min-w-0">
                <History className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <h3 className="m-0 text-xs font-extrabold text-[var(--cu-text-primary)]">
                    {isRtl
                      ? `متبقي من ${snapshot.previousPlanDate ? formatShortDate(snapshot.previousPlanDate, dir) : 'الأمس'}`
                      : `Left over from ${snapshot.previousPlanDate ? formatShortDate(snapshot.previousPlanDate, dir) : 'previous day'}`}
                  </h3>
                </div>
                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-200 text-[10px] font-mono font-bold tabular-nums">
                  {snapshot.rolloverTasks.length}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    void onAddTasksToDailyPlan(snapshot.rolloverTasks.map((i) => i.task.id))
                  }
                  className="min-h-8 md:min-h-7 px-2.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold cursor-pointer transition-colors"
                >
                  {isRtl
                    ? `ترحيل الكل (+${snapshot.rolloverTasks.length})`
                    : `Move all (+${snapshot.rolloverTasks.length})`}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onDismissRollover(snapshot.rolloverTasks.map((i) => i.task.id))
                  }
                  className="min-h-8 md:min-h-7 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-semibold text-[var(--cu-text-secondary)] cursor-pointer transition-colors"
                >
                  {isRtl ? 'تجاهل اليوم' : 'Dismiss'}
                </button>
              </div>
            </div>

            <div className="p-2.5 space-y-1.5">
              {snapshot.rolloverTasks.map((item) => {
                const originText =
                  item.workstream && item.project
                    ? `${item.workstream.name} › ${item.project.title}`
                    : item.project?.title || item.workstream?.name || '';
                const estLabel =
                  typeof item.task.estimatedMinutes === 'number' && item.task.estimatedMinutes > 0
                    ? formatCompactDuration(item.task.estimatedMinutes, dir)
                    : '';
                return (
                  <div
                    key={item.task.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)]"
                  >
                    <div className="min-w-0 flex-1 flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        dir="auto"
                        onClick={() => onSelectTask(item.task.id)}
                        className="text-start text-xs font-bold text-[var(--cu-text-primary)] hover:text-[var(--cu-accent)] cursor-pointer break-words"
                      >
                        {item.task.title}
                      </button>
                      {originText && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm bg-[var(--cu-bg-app)] border border-[var(--cu-border)] text-[10px] font-semibold text-[var(--cu-text-muted)] max-w-[160px]">
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: item.project?.color || item.workstream?.color || 'var(--cu-accent)' }}
                          />
                          <span dir="auto" className="truncate">{originText}</span>
                        </span>
                      )}
                      {estLabel && (
                        <span className="text-[10px] font-mono text-[var(--cu-text-muted)] tabular-nums">
                          {estLabel}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void onToggleTaskInDailyPlan(item.task.id)}
                      aria-label={isRtl ? 'إضافة لقائمة اليوم' : 'Add to Today'}
                      className="min-w-8 min-h-8 md:min-w-7 md:min-h-7 px-2 rounded-md border border-amber-500/35 bg-amber-500/12 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{isRtl ? 'ترحيل' : 'Add'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Smart Suggestion 2: Due Today / Overdue not yet in Daily List */}
        {snapshot.dueTodayOrOverdueTasks.length > 0 && (
          <section className="rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] overflow-hidden">
            <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setDueExpanded((prev) => !prev)}
                className="flex items-center gap-2 min-w-0 flex-1 text-start cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[var(--cu-accent)] shrink-0" />
                <span className="text-xs font-extrabold text-[var(--cu-text-primary)] truncate">
                  {isRtl
                    ? 'مستحقة اليوم أو متأخرة ولم تُضف بعد'
                    : 'Due today or overdue (not yet added)'}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[10px] font-mono font-bold tabular-nums shrink-0">
                  {snapshot.dueTodayOrOverdueTasks.length}
                </span>
                {dueExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" />
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  void onAddTasksToDailyPlan(
                    snapshot.dueTodayOrOverdueTasks.map((i) => i.task.id)
                  )
                }
                className="min-h-8 md:min-h-7 px-2.5 rounded-md border border-[var(--cu-accent)]/40 bg-[var(--cu-accent-soft)] hover:bg-[var(--cu-accent)] hover:text-white text-[var(--cu-accent)] text-[11px] font-bold cursor-pointer transition-colors shrink-0"
              >
                {isRtl ? 'إضافة الكل' : 'Add all'}
              </button>
            </div>

            {dueExpanded && (
              <div className="p-2.5 pt-2 border-t border-[var(--cu-border)] space-y-1.5">
                {snapshot.dueTodayOrOverdueTasks.map((item) => {
                  const relDue = formatRelativeDueDate(
                    item.task.dueDate,
                    dir,
                    false,
                    snapshot.todayStr
                  );
                  const originText =
                    item.workstream && item.project
                      ? `${item.workstream.name} › ${item.project.title}`
                      : item.project?.title || item.workstream?.name || '';
                  return (
                    <div
                      key={item.task.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)]/60"
                    >
                      <div className="min-w-0 flex-1 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          dir="auto"
                          onClick={() => onSelectTask(item.task.id)}
                          className="text-start text-xs font-bold text-[var(--cu-text-primary)] hover:text-[var(--cu-accent)] cursor-pointer break-words"
                        >
                          {item.task.title}
                        </button>
                        {relDue.label && (
                          <span
                            className={cn(
                              'px-1.5 py-0.5 rounded-sm border text-[10px] font-semibold tabular-nums',
                              relDue.tone === 'overdue'
                                ? 'border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                : 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                            )}
                          >
                            {relDue.label}
                          </span>
                        )}
                        {originText && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm bg-[var(--cu-bg-surface)] border border-[var(--cu-border)] text-[10px] font-semibold text-[var(--cu-text-muted)] max-w-[160px]">
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: item.project?.color || item.workstream?.color || 'var(--cu-accent)' }}
                            />
                            <span dir="auto" className="truncate">{originText}</span>
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => void onToggleTaskInDailyPlan(item.task.id)}
                        aria-label={isRtl ? 'إضافة لقائمة اليوم' : 'Add to Today'}
                        className="min-w-8 min-h-8 md:min-w-7 md:min-h-7 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:border-amber-500/50 hover:text-amber-600 dark:hover:text-amber-400 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{isRtl ? 'لليوم' : 'Today'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Morning Picker Overlay */}
      <ResponsiveOverlay
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        dir={dir}
        kind="details"
        title={isRtl ? 'التقاط مهام اليوم من مساحاتك' : "Pick today's tasks from your Spaces"}
        bodyClassName="flex flex-col gap-3 p-0"
      >
        <div className="px-4 pt-3 space-y-2.5 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--cu-text-muted)] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              dir="auto"
              value={pickerQuery}
              onChange={(e) => setPickerQuery(e.target.value)}
              placeholder={isRtl ? 'ابحث في كل المساحات...' : 'Search across all Spaces...'}
              className="w-full h-9 ps-9 pe-8 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)]"
            />
            {pickerQuery && (
              <button
                type="button"
                onClick={() => setPickerQuery('')}
                className="w-6 h-6 flex items-center justify-center text-[var(--cu-text-muted)] absolute end-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={() => setPickerWsFilter('all')}
              className={cn(
                'min-h-8 md:min-h-7 px-2.5 rounded-full border text-[11px] font-bold shrink-0 cursor-pointer transition-colors',
                pickerWsFilter === 'all'
                  ? 'border-[var(--cu-accent)] bg-[var(--cu-accent)] text-white'
                  : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
              )}
            >
              {isRtl ? 'الكل' : 'All'}
            </button>
            {activeWorkstreamsList.map((ws) => (
              <button
                key={ws.id}
                type="button"
                onClick={() => setPickerWsFilter(ws.id)}
                className={cn(
                  'min-h-8 md:min-h-7 px-2.5 rounded-full border text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors',
                  pickerWsFilter === ws.id
                    ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                    : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                )}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: ws.color }}
                />
                <span dir="auto" className="max-w-[120px] truncate">{ws.name}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 pb-3 space-y-4 max-h-[56vh]">
          {pickerGroups.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--cu-text-muted)]">
              {isRtl ? 'لا توجد مهام مفتوحة مطابقة للبحث' : 'No matching open tasks'}
            </div>
          ) : (
            pickerGroups.map((ws) => (
              <div key={ws.id} className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--cu-text-primary)]">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: ws.color }}
                  />
                  <span dir="auto">{ws.name}</span>
                </div>

                {ws.projects.map((proj) => (
                  <div key={proj.id} className="space-y-1 ps-2">
                    <div className="text-[11px] font-bold text-[var(--cu-text-muted)]">
                      {proj.title}
                    </div>
                    <div className="space-y-1">
                      {proj.tasks.map((task) => {
                        const isPicked = snapshot.plannedTaskIds.has(task.id);
                        const relDue = formatRelativeDueDate(
                          task.dueDate,
                          dir,
                          false,
                          snapshot.todayStr
                        );
                        const estLabel =
                          typeof task.estimatedMinutes === 'number' && task.estimatedMinutes > 0
                            ? formatCompactDuration(task.estimatedMinutes, dir)
                            : '';
                        return (
                          <div
                            key={task.id}
                            className={cn(
                              'flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border transition-colors',
                              isPicked
                                ? 'border-amber-500/40 bg-amber-500/[0.08]'
                                : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:border-[var(--cu-border-strong)]'
                            )}
                          >
                            <div className="min-w-0 flex-1 flex flex-wrap items-center gap-1.5">
                              <span dir="auto" className="text-xs font-semibold text-[var(--cu-text-primary)] break-words">
                                {task.title}
                              </span>
                              {relDue.label && (
                                <span
                                  className={cn(
                                    'px-1.5 py-0.5 rounded-sm border text-[9.5px] font-semibold tabular-nums',
                                    relDue.tone === 'overdue'
                                      ? 'border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                      : relDue.tone === 'today'
                                      ? 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                                      : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-muted)]'
                                  )}
                                >
                                  {relDue.label}
                                </span>
                              )}
                              {estLabel && (
                                <span className="text-[10px] font-mono text-[var(--cu-text-muted)] tabular-nums">
                                  {estLabel}
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => void onToggleTaskInDailyPlan(task.id)}
                              className={cn(
                                'min-h-8 md:min-h-7 px-2.5 rounded-md border text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors',
                                isPicked
                                  ? 'border-amber-500/50 bg-amber-500 text-white'
                                  : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-primary)] hover:border-amber-500/50 hover:text-amber-600 dark:hover:text-amber-400'
                              )}
                            >
                              {isPicked ? (
                                <>
                                  <Check className="w-3 h-3 stroke-[2.5]" />
                                  <span>{isRtl ? 'في اليوم' : 'In Today'}</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3 h-3" />
                                  <span>{isRtl ? 'لليوم' : 'Add'}</span>
                                </>
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ))
          )}
        </div>

        {/* Sticky Bottom Summary Bar */}
        <div className="px-4 py-3 border-t border-[var(--cu-border)] bg-[var(--cu-bg-elevated)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--cu-text-primary)] tabular-nums">
            <Sun className="w-4 h-4 text-amber-500 shrink-0" />
            <span>
              {isRtl
                ? `${snapshot.activeCount} مهام${estActiveLabel ? ` · ${estActiveLabel}` : ''}`
                : `${snapshot.activeCount} tasks${estActiveLabel ? ` · ${estActiveLabel}` : ''}`}
            </span>
          </div>
          <button
            type="button"
            data-preserve-white
            onClick={() => setPickerOpen(false)}
            className="min-h-9 px-4 rounded-lg bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-on-accent text-xs font-bold cursor-pointer transition-colors"
          >
            {isRtl ? 'تم — ابدأ الشغل' : 'Done — Start working'}
          </button>
        </div>
      </ResponsiveOverlay>
    </div>
  );
};
