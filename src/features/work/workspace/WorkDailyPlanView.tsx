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
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Flag,
  GripVertical,
  History,
  Hourglass,
  ListChecks,
  ListTree,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { workspaceStorage } from '../../../db/workspaceScope';
import { WorkLiveElapsedTimer } from './WorkLiveElapsedTimer';
import { cn } from '../../../lib/utils';
import type {
  LifeProject,
  LifeTask,
  WorkFolder,
  Workstream,
} from '../../../types';
import { CLICKUP_PRIORITY_MAP } from '../design/clickupTokens';
import { normalizeTaskStatus } from '../focus/focusEngine';
import {
  classifyDailyItemContext,
  computeSlotPreservingTaskOrder,
  formatCompactDuration,
  type WorkDailyContextFilter,
  type WorkDailyPlanItem,
  type WorkDailyPlanSnapshot,
  type WorkDailySharedBundleInput,
} from './workDailyPlanEngine';
import { WorkDurationPicker } from './WorkDurationPicker';
import { WorkCompactSelect, type WorkCompactSelectOption } from './WorkCompactSelect';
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
  sharedBundles?: WorkDailySharedBundleInput[];
  sharedSpaceContextMap?: Record<string, 'work' | 'personal'>;
  statusStore: WorkStatusConfigStore;
  focusedTaskId: string | null;
  activeFocusStartedAt?: string | null;
  elapsedSeconds?: number;
  searchQuery?: string;
  onSelectTask: (taskId: string) => void;
  onPatchTask: (taskId: string, patch: Partial<LifeTask>, promptWaiting?: boolean) => Promise<void>;
  onChangeTaskStatus: (taskId: string, status: WorkCustomStatus) => Promise<void>;
  onToggleFocus: (taskId: string) => Promise<void>;
  onOpenTaskMenu: (task: LifeTask, position: { x: number; y: number }) => void;
  onToggleTaskInDailyPlan: (taskId: string) => Promise<void>;
  onToggleEssential: (taskId: string) => Promise<void>;
  onAddTasksToDailyPlan: (taskIds: string[]) => Promise<void>;
  onRemoveTaskFromDailyPlan: (taskId: string) => Promise<void>;
  onReorderDailyPlan: (orderedTaskIds: string[]) => Promise<void>;
  onDismissRollover: (taskIds: string[]) => void;
  onQuickCreateDailyTask: (title: string, workstreamId?: string) => Promise<void>;
  onNavigateToOrigin: (scope: WorkScope) => void;
}

type DailyViewGrouping = 'manual' | 'workstream';
type DailyMainTab = 'active' | 'completed' | 'waiting' | 'suggestions';
type SuggestionsSubTab = 'rollover' | 'due';

const SIDE_RAIL_PREF_KEY = 'work_daily_side_rail_open';

function loadSideRailOpen(): boolean {
  try {
    const raw = workspaceStorage.getItem(SIDE_RAIL_PREF_KEY);
    if (raw === '0' || raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

function saveSideRailOpen(open: boolean): void {
  try {
    workspaceStorage.setItem(SIDE_RAIL_PREF_KEY, open ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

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

function buildOriginDisplay(item: WorkDailyPlanItem): {
  parts: string[];
  fullPath: string;
} {
  if (item.sharedMeta) {
    const owner = item.sharedMeta.ownerName.trim();
    const tail = (item.project?.title || item.workstream?.name || '').trim();
    const parts = [owner, tail].filter(Boolean);
    const fullPath = [owner, item.workstream?.name, item.project?.title]
      .filter((s): s is string => Boolean(s && s.trim()))
      .join(' › ');
    return { parts, fullPath };
  }
  const ws = (item.workstream?.name || '').trim();
  const proj = (item.project?.title || '').trim();
  const parts = [ws, proj].filter(Boolean);
  return { parts, fullPath: parts.join(' › ') };
}

const OriginChip: React.FC<{
  item: WorkDailyPlanItem;
  onNavigate?: (scope: WorkScope) => void;
  className?: string;
}> = ({ item, onNavigate, className }) => {
  const { parts, fullPath } = buildOriginDisplay(item);
  if (parts.length === 0) return null;
  const isShared = Boolean(item.sharedMeta);
  const originColor = item.project?.color || item.workstream?.color || 'var(--cu-accent)';
  const originScope = item.sharedMeta?.originScope ?? buildOriginScope(item);

  const inner = (
    <>
      {isShared ? (
        <Users className="w-2.5 h-2.5 text-[var(--cu-accent)] shrink-0" />
      ) : (
        <span
          className="w-1.5 h-1.5 rounded-full shrink-0"
          style={{ backgroundColor: originColor }}
        />
      )}
      <span className="inline-flex items-center gap-1 min-w-0">
        {parts.map((part, idx) => (
          <React.Fragment key={idx}>
            {idx > 0 && <span className="opacity-50 shrink-0">·</span>}
            <bdi className="truncate max-w-[110px]">{part}</bdi>
          </React.Fragment>
        ))}
      </span>
    </>
  );

  const sharedCls = cn(
    'inline-flex max-w-[230px] items-center gap-1 min-h-6 h-[22px] px-1.5 rounded-sm border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[10.5px] font-semibold text-[var(--cu-text-secondary)] shrink-0',
    className
  );

  if (originScope && onNavigate) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onNavigate(originScope);
        }}
        title={fullPath}
        className={cn(
          sharedCls,
          'hover:border-[var(--cu-accent)]/50 hover:text-[var(--cu-accent)] cursor-pointer transition-colors'
        )}
      >
        {inner}
      </button>
    );
  }

  return (
    <span title={fullPath} className={sharedCls}>
      {inner}
    </span>
  );
};

interface DailyTaskRowProps {
  item: WorkDailyPlanItem;
  dir: 'ltr' | 'rtl';
  orderNumber?: number;
  dndEnabled: boolean;
  todayStr: string;
  projects: LifeProject[];
  folders: WorkFolder[];
  workstreams: Workstream[];
  statusStore: WorkStatusConfigStore;
  focusedTaskId: string | null;
  activeFocusStartedAt?: string | null;
  elapsedSeconds?: number;
  onSelectTask: (taskId: string) => void;
  onPatchTask: (taskId: string, patch: Partial<LifeTask>, promptWaiting?: boolean) => Promise<void>;
  onChangeTaskStatus: (taskId: string, status: WorkCustomStatus) => Promise<void>;
  onToggleFocus: (taskId: string) => Promise<void>;
  onOpenTaskMenu: (task: LifeTask, position: { x: number; y: number }) => void;
  onToggleEssential: (taskId: string) => Promise<void>;
  onRemoveTaskFromDailyPlan: (taskId: string) => Promise<void>;
  onNavigateToOrigin: (scope: WorkScope) => void;
}

const DailyTaskRow: React.FC<DailyTaskRowProps> = React.memo(({
  item,
  dir,
  orderNumber,
  dndEnabled,
  todayStr,
  projects,
  folders,
  workstreams,
  statusStore,
  focusedTaskId,
  activeFocusStartedAt = null,
  elapsedSeconds = 0,
  onSelectTask,
  onPatchTask,
  onChangeTaskStatus,
  onToggleFocus,
  onOpenTaskMenu,
  onToggleEssential,
  onRemoveTaskFromDailyPlan,
  onNavigateToOrigin,
}) => {
  const isRtl = dir === 'rtl';
  const task = item.task;
  const isDone = item.isDone;
  const isShared = Boolean(item.sharedMeta);
  const isRowReadOnly = Boolean(item.sharedMeta?.readOnly);
  const isFocused = !isShared && focusedTaskId === task.id;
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
  const accentStripColor =
    item.workstream?.color ||
    item.project?.color ||
    (isShared ? '#7b68ee' : 'var(--cu-accent)');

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
        'group relative overflow-hidden flex items-start gap-2 ps-3.5 pe-2.5 py-2.5 rounded-lg border transition-colors',
        isDragging
          ? 'z-30 bg-[var(--cu-bg-elevated)] border-[var(--cu-accent)] shadow-lg opacity-95'
          : isFocused
          ? 'bg-rose-50/45 dark:bg-rose-500/[0.06] border-rose-500/40'
          : item.isEssential && !isDone
          ? 'bg-amber-500/[0.045] border-amber-500/40 hover:border-amber-500/55'
          : 'bg-[var(--cu-bg-surface)] border-[var(--cu-border)] hover:border-[var(--cu-border-strong)] hover:bg-[var(--cu-bg-surface-hover)]/40'
      )}
    >
      {/* 3px leading Space color strip */}
      <span
        aria-hidden="true"
        className="absolute inset-y-0 start-0 w-[3px]"
        style={{ backgroundColor: accentStripColor }}
      />

      {/* Merged order number / drag handle (1 slot) */}
      {dndEnabled && (
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={isRtl ? 'سحب لإعادة الترتيب' : 'Drag to reorder'}
          title={isRtl ? 'اسحب لإعادة الترتيب' : 'Drag to reorder'}
          className="mt-0.5 w-6 h-5 rounded flex items-center justify-center shrink-0 text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-grab active:cursor-grabbing touch-none"
        >
          {typeof orderNumber === 'number' && (
            <span className="hidden md:inline group-hover:hidden text-[11px] font-mono font-bold tabular-nums leading-none">
              {orderNumber}
            </span>
          )}
          <GripVertical className="w-3.5 h-3.5 md:hidden md:group-hover:block" />
        </button>
      )}

      {/* Single start-side quick completion circle */}
      <button
        type="button"
        disabled={isRowReadOnly}
        onClick={() =>
          void onPatchTask(task.id, {
            status: isDone ? 'TODO' : 'DONE',
            isCompleted: !isDone,
            completedAt: isDone ? undefined : new Date().toISOString(),
          })
        }
        aria-label={
          isRowReadOnly
            ? isRtl ? 'للقراءة فقط' : 'View only'
            : isDone
            ? isRtl ? 'إعادة فتح المهمة' : 'Reopen task'
            : isRtl ? 'إنهاء المهمة' : 'Complete task'
        }
        title={
          isRowReadOnly
            ? isRtl ? 'للقراءة فقط' : 'View only'
            : isDone
            ? isRtl ? 'إعادة فتح المهمة' : 'Reopen task'
            : isRtl ? 'إنهاء المهمة' : 'Complete task'
        }
        className={cn(
          'mt-[3px] w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-all',
          isDone
            ? 'border-emerald-500 bg-emerald-500 text-white cursor-pointer'
            : isRowReadOnly
            ? 'border-[var(--cu-border)] opacity-45 cursor-not-allowed'
            : 'border-[var(--cu-border-strong)] hover:border-emerald-500 hover:bg-emerald-500/10 text-transparent hover:text-emerald-500 cursor-pointer'
        )}
      >
        <Check className="w-3 h-3 stroke-[3]" />
      </button>

      {/* Strict 2-Line Body */}
      <div className="flex-1 min-w-0 flex flex-col gap-1.5">
        {/* Line 1: Clean Title + Top-end Hover Actions */}
        <div className="flex items-start justify-between gap-2 min-w-0">
          <button
            type="button"
            dir="auto"
            onClick={() => onSelectTask(task.id)}
            className={cn(
              'flex-1 min-w-0 text-start text-[13.5px] font-bold leading-snug cursor-pointer hover:text-[var(--cu-accent)] transition-colors break-words',
              isDone ? 'line-through text-[var(--cu-text-muted)]' : 'text-[var(--cu-text-primary)]'
            )}
          >
            {task.title}
          </button>

          <div className="flex items-center gap-0.5 shrink-0 -mt-0.5">
            {!isDone && !isShared && (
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
                  'h-7 rounded-full border inline-flex items-center gap-1 text-[10.5px] font-mono font-extrabold shrink-0 cursor-pointer transition-all',
                  isFocused
                    ? 'ps-2 pe-1 bg-rose-50 dark:bg-rose-500/15 border-rose-500/45 text-rose-600 dark:text-rose-300 shadow-xs opacity-100'
                    : 'w-7 justify-center rounded-md border-transparent hover:border-[var(--cu-border)] text-[var(--cu-text-muted)] hover:text-[var(--cu-status-done)] hover:bg-[var(--cu-status-done-soft)]/50 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100'
                )}
              >
                {isFocused ? (
                  <>
                    <span className="relative flex h-1.5 w-1.5 shrink-0">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-rose-500" />
                    </span>
                    <WorkLiveElapsedTimer
                      startedAt={activeFocusStartedAt}
                      fallbackSeconds={elapsedSeconds}
                      className="tabular-nums"
                    />
                    <span className="w-4 h-4 rounded-full bg-rose-500 text-white inline-flex items-center justify-center shrink-0">
                      <Pause className="w-2.5 h-2.5 fill-current" />
                    </span>
                  </>
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => void onToggleEssential(task.id)}
              aria-pressed={item.isEssential}
              aria-label={
                item.isEssential
                  ? isRtl ? 'إزالة من أهم مهام اليوم' : 'Remove key focus flag'
                  : isRtl ? 'تمييز كأهم مهمة اليوم' : 'Mark as key focus task'
              }
              title={
                item.isEssential
                  ? isRtl ? 'إزالة من أهم مهام اليوم' : 'Remove key focus flag'
                  : isRtl ? 'تمييز كأهم مهمة اليوم' : 'Mark as key focus task'
              }
              className={cn(
                'w-7 h-7 rounded-md flex items-center justify-center cursor-pointer transition-all',
                item.isEssential
                  ? 'text-amber-500 bg-amber-500/12 opacity-100'
                  : 'text-[var(--cu-text-muted)] hover:text-amber-500 hover:bg-amber-500/10 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100'
              )}
            >
              <Star className={cn('w-3.5 h-3.5', item.isEssential && 'fill-amber-400')} />
            </button>

            <button
              type="button"
              onClick={() => void onRemoveTaskFromDailyPlan(task.id)}
              aria-label={isRtl ? 'إزالة من قائمة اليوم' : "Remove from Today's List"}
              title={isRtl ? 'إزالة من قائمة اليوم (تبقى في مساحتها)' : 'Remove from Today (keeps task in its Space)'}
              className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-500/10 cursor-pointer transition-all md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100"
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
              className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer transition-all md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100"
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Line 2: Unified Slim Metadata Strip */}
        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
          {!isDone && (
            <WorkTaskStatusSquare
              variant="pill"
              task={task}
              dir={dir}
              readOnly={isRowReadOnly}
              statusList={statusList}
              taskStatusOverrides={statusStore.taskOverrides}
              onChangeTaskStatus={onChangeTaskStatus}
              onPatchTask={onPatchTask}
            />
          )}

          <OriginChip item={item} onNavigate={onNavigateToOrigin} />

          {item.isEssential && !isDone && (
            <span className="inline-flex items-center gap-0.5 min-h-6 h-[22px] px-1.5 rounded-sm border border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300 text-[10px] font-bold shrink-0">
              <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-500" />
              <span>{isRtl ? 'أساسية' : 'Key'}</span>
            </span>
          )}

          {isRowReadOnly && (
            <span className="inline-flex items-center min-h-6 h-[22px] px-1.5 rounded-sm border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[10px] font-bold text-[var(--cu-text-muted)] shrink-0">
              {isRtl ? 'للقراءة فقط' : 'View only'}
            </span>
          )}

          {showPriorityFlag && pMeta && (
            <span
              className="inline-flex items-center gap-1 min-h-6 h-[22px] px-1.5 rounded-sm border border-[var(--cu-border)] bg-[var(--cu-bg-app)] font-semibold shrink-0"
              style={{ color: pMeta.color }}
            >
              <Flag className="w-2.5 h-2.5 fill-current" />
              <span>{isRtl ? pMeta.labelAr : pMeta.labelEn}</span>
            </span>
          )}

          {subStats.total > 0 && (
            <span className="inline-flex items-center gap-1 min-h-6 h-[22px] px-1.5 rounded-sm border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-muted)] font-semibold tabular-nums shrink-0">
              <ListTree className="w-2.5 h-2.5" />
              <span>{subStats.completed}/{subStats.total}</span>
            </span>
          )}

          {relDue.label && (
            <span
              className={cn(
                'inline-flex items-center gap-1 min-h-6 h-[22px] px-1.5 rounded-sm border font-semibold tabular-nums shrink-0',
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

          {!isDone && !isRowReadOnly ? (
            <div onClick={(e) => e.stopPropagation()} className="inline-flex items-center shrink-0">
              <WorkDurationPicker
                value={task.estimatedMinutes}
                dir={dir}
                compact
                placeholder={isRtl ? '+ وقت' : '+ Est'}
                onChange={(mins) => void onPatchTask(task.id, { estimatedMinutes: mins })}
                ariaLabel={isRtl ? 'تعديل الوقت المتوقع' : 'Edit estimated time'}
                className={cn(
                  'min-h-6 h-[22px] px-1.5 rounded-sm border text-[10.5px] font-mono font-semibold tabular-nums',
                  estLabel
                    ? 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:border-[var(--cu-accent)]/50'
                    : 'border-dashed border-[var(--cu-border)] bg-transparent text-[var(--cu-text-muted)] opacity-75 md:opacity-0 md:group-hover:opacity-100 focus-within:opacity-100 hover:border-[var(--cu-accent)]/50 hover:text-[var(--cu-text-primary)]'
                )}
              />
            </div>
          ) : estLabel ? (
            <span className="inline-flex items-center gap-1 min-h-6 h-[22px] px-1.5 rounded-sm border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] font-mono font-semibold tabular-nums shrink-0">
              <Clock className="w-2.5 h-2.5 text-[var(--cu-text-muted)]" />
              <span>{estLabel}</span>
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
});
DailyTaskRow.displayName = 'DailyTaskRow';

export const WorkDailyPlanView: React.FC<WorkDailyPlanViewProps> = ({
  dir,
  snapshot,
  workdayCapacityMinutes,
  allWorkTasks,
  projects,
  folders,
  workstreams,
  sharedBundles = [],
  sharedSpaceContextMap = {},
  statusStore,
  focusedTaskId,
  activeFocusStartedAt = null,
  elapsedSeconds = 0,
  searchQuery = '',
  onSelectTask,
  onPatchTask,
  onChangeTaskStatus,
  onToggleFocus,
  onOpenTaskMenu,
  onToggleTaskInDailyPlan,
  onToggleEssential,
  onAddTasksToDailyPlan,
  onRemoveTaskFromDailyPlan,
  onReorderDailyPlan,
  onDismissRollover,
  onQuickCreateDailyTask,
  onNavigateToOrigin,
}) => {
  const isRtl = dir === 'rtl';
  const [grouping, setGrouping] = useState<DailyViewGrouping>('manual');
  const [sideRailOpen, setSideRailOpen] = useState<boolean>(() => loadSideRailOpen());
  const [activeTab, setActiveTab] = useState<DailyMainTab>('active');
  const [contextFilter, setContextFilter] = useState<WorkDailyContextFilter>('all');
  const [suggestionsTab, setSuggestionsTab] = useState<SuggestionsSubTab>(() =>
    snapshot.rolloverTasks.length > 0 ? 'rollover' : 'due'
  );
  const [quickTitle, setQuickTitle] = useState('');
  const [quickWorkstreamId, setQuickWorkstreamId] = useState<string>('');
  const [quickBusy, setQuickBusy] = useState(false);

  // Morning Picker modal state
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerWsFilter, setPickerWsFilter] = useState<string>('all');

  const suggestionsCount =
    snapshot.rolloverTasks.length + snapshot.dueTodayOrOverdueTasks.length;

  useEffect(() => {
    if (suggestionsTab === 'rollover' && snapshot.rolloverTasks.length === 0 && snapshot.dueTodayOrOverdueTasks.length > 0) {
      setSuggestionsTab('due');
    } else if (suggestionsTab === 'due' && snapshot.dueTodayOrOverdueTasks.length === 0 && snapshot.rolloverTasks.length > 0) {
      setSuggestionsTab('rollover');
    }
  }, [suggestionsTab, snapshot.rolloverTasks.length, snapshot.dueTodayOrOverdueTasks.length]);

  const handleToggleSideRail = () => {
    setSideRailOpen((prev) => {
      const next = !prev;
      saveSideRailOpen(next);
      if (next && (activeTab === 'waiting' || activeTab === 'suggestions')) {
        setActiveTab('active');
      }
      return next;
    });
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const matchesQuery = (i: WorkDailyPlanItem) => {
    if (!normalizedQuery) return true;
    return (
      i.task.title.toLowerCase().includes(normalizedQuery) ||
      (i.project?.title ?? '').toLowerCase().includes(normalizedQuery) ||
      (i.workstream?.name ?? '').toLowerCase().includes(normalizedQuery) ||
      (i.sharedMeta?.ownerName ?? '').toLowerCase().includes(normalizedQuery)
    );
  };

  const searchedActiveItems = useMemo(
    () => snapshot.activeItems.filter(matchesQuery),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [snapshot.activeItems, normalizedQuery]
  );

  const searchedCompletedItems = useMemo(
    () => snapshot.completedItems.filter(matchesQuery),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [snapshot.completedItems, normalizedQuery]
  );

  const currentTabBaseItems =
    activeTab === 'completed' ? searchedCompletedItems : searchedActiveItems;

  const contextCounts = useMemo(() => {
    let work = 0;
    let personal = 0;
    for (const item of currentTabBaseItems) {
      if (classifyDailyItemContext(item, sharedSpaceContextMap) === 'personal') personal += 1;
      else work += 1;
    }
    return { all: currentTabBaseItems.length, work, personal };
  }, [currentTabBaseItems, sharedSpaceContextMap]);

  const visibleActiveItems = useMemo(
    () =>
      contextFilter === 'all'
        ? searchedActiveItems
        : searchedActiveItems.filter(
            (i) => classifyDailyItemContext(i, sharedSpaceContextMap) === contextFilter
          ),
    [searchedActiveItems, contextFilter, sharedSpaceContextMap]
  );

  const visibleCompletedItems = useMemo(
    () =>
      contextFilter === 'all'
        ? searchedCompletedItems
        : searchedCompletedItems.filter(
            (i) => classifyDailyItemContext(i, sharedSpaceContextMap) === contextFilter
          ),
    [searchedCompletedItems, contextFilter, sharedSpaceContextMap]
  );

  const allActiveTaskIds = useMemo(
    () => snapshot.activeItems.map((i) => i.task.id),
    [snapshot.activeItems]
  );

  const essentialActiveItems = useMemo(
    () => visibleActiveItems.filter((i) => i.isEssential),
    [visibleActiveItems]
  );

  const regularActiveItems = useMemo(
    () => visibleActiveItems.filter((i) => !i.isEssential),
    [visibleActiveItems]
  );

  const essentialActiveIds = useMemo(
    () => essentialActiveItems.map((i) => i.task.id),
    [essentialActiveItems]
  );

  const regularActiveIds = useMemo(
    () => regularActiveItems.map((i) => i.task.id),
    [regularActiveItems]
  );

  const baseManualDndAllowed = grouping === 'manual' && !normalizedQuery;
  const essentialDndEnabled = baseManualDndAllowed && essentialActiveItems.length > 1;
  const regularDndEnabled = baseManualDndAllowed && regularActiveItems.length > 1;

  const groupedByWorkstream = useMemo(() => {
    const map = new Map<
      string,
      { id: string; label: string; color: string; items: WorkDailyPlanItem[] }
    >();
    for (const item of visibleActiveItems) {
      const key = item.sharedMeta
        ? `shared:${item.sharedMeta.ownerId}`
        : item.workstream?.id ?? '__unassigned__';
      const existing = map.get(key);
      if (existing) {
        existing.items.push(item);
      } else {
        map.set(key, {
          id: key,
          label: item.sharedMeta
            ? isRtl
              ? `مشتركة · ${item.sharedMeta.ownerName}`
              : `Shared · ${item.sharedMeta.ownerName}`
            : item.workstream?.name ?? (isRtl ? 'بدون مساحة' : 'No Space'),
          color: item.sharedMeta ? '#7b68ee' : item.workstream?.color ?? '#64748b',
          items: [item],
        });
      }
    }
    return [...map.values()].map((group) => ({
      ...group,
      items: [
        ...group.items.filter((i) => i.isEssential),
        ...group.items.filter((i) => !i.isEssential),
      ],
    }));
  }, [visibleActiveItems, isRtl]);

  const handleGroupDragEnd = (event: DragEndEvent, subsetIds: string[]) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const nextOrder = computeSlotPreservingTaskOrder(
      allActiveTaskIds,
      subsetIds,
      String(active.id),
      String(over.id)
    );
    if (!nextOrder) return;
    void onReorderDailyPlan(nextOrder);
  };

  const handleQuickAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed || quickBusy) return;
    setQuickBusy(true);
    try {
      await onQuickCreateDailyTask(trimmed, quickWorkstreamId || undefined);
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

  // Smart default Space selection synced with active context filter
  useEffect(() => {
    if (quickWorkstreamId && !activeWorkstreamsList.some((w) => w.id === quickWorkstreamId)) {
      setQuickWorkstreamId('');
      return;
    }
    const current = quickWorkstreamId
      ? activeWorkstreamsList.find((w) => w.id === quickWorkstreamId)
      : undefined;
    if (contextFilter === 'personal') {
      if (current?.engagementType !== 'personal') {
        const firstPersonal = activeWorkstreamsList.find((w) => w.engagementType === 'personal');
        if (firstPersonal) setQuickWorkstreamId(firstPersonal.id);
      }
    } else if (contextFilter === 'work') {
      if (current?.engagementType === 'personal') {
        const firstWork = activeWorkstreamsList.find((w) => w.engagementType !== 'personal');
        setQuickWorkstreamId(firstWork?.id ?? '');
      }
    }
  }, [contextFilter, activeWorkstreamsList, quickWorkstreamId]);

  const quickSpaceOptions = useMemo<WorkCompactSelectOption[]>(
    () => [
      { value: '', label: isRtl ? 'بدون مساحة' : 'No Space' },
      ...activeWorkstreamsList.map((ws) => ({
        value: ws.id,
        label: ws.name,
        color: ws.color,
        group:
          ws.engagementType === 'personal'
            ? isRtl ? 'شخصي' : 'Personal'
            : isRtl ? 'العمل' : 'Work',
      })),
    ],
    [activeWorkstreamsList, isRtl]
  );

  const selectedQuickSpace = useMemo(
    () =>
      quickWorkstreamId
        ? activeWorkstreamsList.find((w) => w.id === quickWorkstreamId)
        : undefined,
    [activeWorkstreamsList, quickWorkstreamId]
  );

  const pickerGroups = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    const out: Array<{
      id: string;
      name: string;
      color: string;
      isShared?: boolean;
      projects: Array<{ id: string; title: string; tasks: LifeTask[] }>;
    }> = [];

    if (pickerWsFilter !== '__shared__') {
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

      for (const ws of byWs.values()) {
        out.push({
          id: ws.id,
          name: ws.name,
          color: ws.color,
          projects: [...ws.projects.values()].map((p) => ({
            ...p,
            tasks: p.tasks.sort((a, b) => {
              const aDue = a.dueDate ?? '9999-99-99';
              const bDue = b.dueDate ?? '9999-99-99';
              if (aDue !== bDue) return aDue.localeCompare(bDue);
              return a.title.localeCompare(b.title);
            }),
          })),
        });
      }
    }

    if (pickerWsFilter === 'all' || pickerWsFilter === '__shared__') {
      const seenSharedIds = new Set<string>();
      for (const bundle of sharedBundles) {
        const bProjMap = buildProjectMap(bundle.projects);
        const bWsMap = buildWorkstreamMap(bundle.workstreams);
        const openShared = bundle.tasks.filter((t) => {
          if (seenSharedIds.has(t.id)) return false;
          if (t.isArchived) return false;
          if (t.calendarItemType === 'event' || t.calendarItemType === 'reminder') return false;
          if (normalizeTaskStatus(t) === 'DONE') return false;
          if (q) {
            const projTitle = t.projectId ? bProjMap.get(t.projectId)?.title ?? '' : '';
            const wsId = resolveTaskWorkstreamId(t, bProjMap);
            const wsName = wsId ? bWsMap.get(wsId)?.name ?? '' : '';
            if (
              !t.title.toLowerCase().includes(q) &&
              !projTitle.toLowerCase().includes(q) &&
              !wsName.toLowerCase().includes(q) &&
              !bundle.ownerName.toLowerCase().includes(q)
            ) {
              return false;
            }
          }
          seenSharedIds.add(t.id);
          return true;
        });
        if (openShared.length === 0) continue;

        const byProj = new Map<string, { id: string; title: string; tasks: LifeTask[] }>();
        for (const task of openShared) {
          const pId = task.projectId ?? '__shared_direct__';
          const proj = task.projectId ? bProjMap.get(task.projectId) : undefined;
          let pGroup = byProj.get(pId);
          if (!pGroup) {
            pGroup = {
              id: pId,
              title: proj?.title ?? (isRtl ? 'مهام مشتركة' : 'Shared tasks'),
              tasks: [],
            };
            byProj.set(pId, pGroup);
          }
          pGroup.tasks.push(task);
        }

        out.push({
          id: `shared:${bundle.grantId}`,
          name: isRtl ? `مشتركة من ${bundle.ownerName}` : `Shared by ${bundle.ownerName}`,
          color: '#7b68ee',
          isShared: true,
          projects: [...byProj.values()].map((p) => ({
            ...p,
            tasks: p.tasks.sort((a, b) =>
              (a.dueDate ?? '9999-99-99').localeCompare(b.dueDate ?? '9999-99-99')
            ),
          })),
        });
      }
    }

    return out;
  }, [allWorkTasks, sharedBundles, projectMap, workstreamMap, pickerWsFilter, pickerQuery, isRtl]);

  const hasSharedOpenTasks = useMemo(
    () =>
      sharedBundles.some((b) =>
        b.tasks.some(
          (t) =>
            !t.isArchived &&
            t.calendarItemType !== 'event' &&
            t.calendarItemType !== 'reminder' &&
            normalizeTaskStatus(t) !== 'DONE'
        )
      ),
    [sharedBundles]
  );

  // Shared Waiting Card renderer (used in Desktop Side Rail AND Mobile/Collapsed tab)
  const renderWaitingCard = () => (
    <section className="rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] overflow-hidden">
      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 border-b border-[var(--cu-border)]/80">
        <div className="flex items-center gap-2 min-w-0">
          <Hourglass className="w-4 h-4 text-amber-500 shrink-0" />
          <h3 className="m-0 text-xs font-extrabold text-[var(--cu-text-primary)] truncate">
            {isRtl ? 'بانتظار رد' : 'Waiting on'}
          </h3>
        </div>
        <span
          className={cn(
            'px-1.5 py-0.5 rounded text-[10px] font-mono font-bold tabular-nums',
            snapshot.waitingCount > 0
              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
              : 'bg-[var(--cu-bg-app)] text-[var(--cu-text-muted)]'
          )}
        >
          {snapshot.waitingCount}
        </span>
      </div>

      <div className="p-2.5 space-y-2">
        {snapshot.waitingItems.length === 0 ? (
          <p className="m-0 py-3 px-2 text-center text-[11.5px] text-[var(--cu-text-muted)]">
            {isRtl ? 'لا توجد مهام معلّقة بانتظار رد.' : 'No tasks currently waiting.'}
          </p>
        ) : (
          snapshot.waitingItems.map((item) => {
            const task = item.task;
            const isReadOnly = Boolean(item.sharedMeta?.readOnly);
            const waitLabel =
              task.waitingContext?.waitingOn?.trim() ||
              task.waitingContext?.waitingReason?.trim() ||
              '';
            return (
              <div
                key={task.id}
                className="relative overflow-hidden rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)]/55 ps-3 pe-2.5 py-2 space-y-1.5"
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 start-0 w-[3px]"
                  style={{
                    backgroundColor:
                      item.workstream?.color || item.project?.color || '#f59e0b',
                  }}
                />
                <div className="flex items-start justify-between gap-1.5">
                  <button
                    type="button"
                    dir="auto"
                    onClick={() => onSelectTask(task.id)}
                    className="flex-1 min-w-0 text-start text-xs font-bold text-[var(--cu-text-primary)] hover:text-[var(--cu-accent)] cursor-pointer leading-snug break-words"
                  >
                    {task.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => void onRemoveTaskFromDailyPlan(task.id)}
                    aria-label={isRtl ? 'إزالة من قائمة اليوم' : "Remove from Today's List"}
                    className="w-6 h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-amber-600 hover:bg-amber-500/10 cursor-pointer shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>

                {waitLabel && (
                  <p dir="auto" className="m-0 text-[10.5px] font-medium text-amber-700 dark:text-amber-300 leading-snug">
                    {isRtl ? `بانتظار: ${waitLabel}` : `Waiting: ${waitLabel}`}
                  </p>
                )}

                <div className="flex items-center justify-between gap-1.5 pt-0.5">
                  <OriginChip item={item} onNavigate={onNavigateToOrigin} className="max-w-[170px]" />
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={() =>
                        void onPatchTask(task.id, {
                          status: 'IN_PROGRESS',
                          isCompleted: false,
                        })
                      }
                      className="min-h-7 md:min-h-6 h-6 px-2 rounded-md border border-[var(--cu-accent)]/35 bg-[var(--cu-accent-soft)] hover:bg-[var(--cu-accent)] hover:text-white text-[var(--cu-accent)] text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                      <span>{isRtl ? 'استئناف' : 'Resume'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );

  // Shared Suggestions Card renderer (used in Desktop Side Rail AND Mobile/Collapsed tab)
  const renderSuggestionsCard = () => (
    <section className="rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] overflow-hidden">
      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 border-b border-[var(--cu-border)]/80">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-[var(--cu-accent)] shrink-0" />
          <h3 className="m-0 text-xs font-extrabold text-[var(--cu-text-primary)] truncate">
            {isRtl ? 'لإضافتها لليوم' : 'Add to Today'}
          </h3>
        </div>
        <span className="px-1.5 py-0.5 rounded bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[10px] font-mono font-bold tabular-nums">
          {suggestionsCount}
        </span>
      </div>

      {/* Sub-tabs: From yesterday | Due today */}
      <div className="px-2.5 pt-2.5">
        <div
          role="tablist"
          className="grid grid-cols-2 gap-1 p-0.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={suggestionsTab === 'rollover'}
            onClick={() => setSuggestionsTab('rollover')}
            className={cn(
              'min-h-8 md:min-h-7 px-2 rounded-md text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors',
              suggestionsTab === 'rollover'
                ? 'bg-[var(--cu-bg-surface)] text-[var(--cu-text-primary)] shadow-xs'
                : 'text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)]'
            )}
          >
            <History className="w-3 h-3 shrink-0" />
            <span>{isRtl ? 'من الأمس' : 'Rollover'}</span>
            <span className="text-[10px] font-mono tabular-nums opacity-80">
              ({snapshot.rolloverTasks.length})
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={suggestionsTab === 'due'}
            onClick={() => setSuggestionsTab('due')}
            className={cn(
              'min-h-8 md:min-h-7 px-2 rounded-md text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors',
              suggestionsTab === 'due'
                ? 'bg-[var(--cu-bg-surface)] text-[var(--cu-text-primary)] shadow-xs'
                : 'text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)]'
            )}
          >
            <Calendar className="w-3 h-3 shrink-0" />
            <span>{isRtl ? 'مستحق' : 'Due'}</span>
            <span className="text-[10px] font-mono tabular-nums opacity-80">
              ({snapshot.dueTodayOrOverdueTasks.length})
            </span>
          </button>
        </div>
      </div>

      <div className="p-2.5 space-y-2">
        {suggestionsTab === 'rollover' ? (
          snapshot.rolloverTasks.length === 0 ? (
            <p className="m-0 py-3 px-2 text-center text-[11.5px] text-[var(--cu-text-muted)]">
              {isRtl ? 'ممتاز — لا توجد مهام متبقية من الأمس.' : 'All clear — nothing left over.'}
            </p>
          ) : (
            <>
              <div className="flex items-center justify-between gap-1.5 px-0.5">
                <span className="text-[10.5px] font-semibold text-[var(--cu-text-muted)] truncate">
                  {snapshot.previousPlanDate
                    ? formatShortDate(snapshot.previousPlanDate, dir)
                    : isRtl
                    ? 'الأمس'
                    : 'Previous'}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      void onAddTasksToDailyPlan(snapshot.rolloverTasks.map((i) => i.task.id))
                    }
                    className="min-h-7 md:min-h-6 px-2 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-[10.5px] font-bold cursor-pointer transition-colors"
                  >
                    {isRtl ? `ترحيل الكل` : 'Move all'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onDismissRollover(snapshot.rolloverTasks.map((i) => i.task.id))
                    }
                    className="min-h-7 md:min-h-6 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:bg-[var(--cu-bg-surface-hover)] text-[10.5px] font-semibold text-[var(--cu-text-secondary)] cursor-pointer transition-colors"
                  >
                    {isRtl ? 'تجاهل اليوم' : 'Dismiss'}
                  </button>
                </div>
              </div>
              <div className="space-y-1.5">
                {snapshot.rolloverTasks.map((item) => {
                  const estLabel =
                    typeof item.task.estimatedMinutes === 'number' && item.task.estimatedMinutes > 0
                      ? formatCompactDuration(item.task.estimatedMinutes, dir)
                      : '';
                  return (
                    <div
                      key={item.task.id}
                      className="flex items-start justify-between gap-2 px-2.5 py-2 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)]/55"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <button
                          type="button"
                          dir="auto"
                          onClick={() => onSelectTask(item.task.id)}
                          className="text-start text-xs font-bold text-[var(--cu-text-primary)] hover:text-[var(--cu-accent)] cursor-pointer break-words leading-snug block"
                        >
                          {item.task.title}
                        </button>
                        <div className="flex flex-wrap items-center gap-1">
                          <OriginChip item={item} className="max-w-[175px]" />
                          {estLabel && (
                            <span className="text-[10px] font-mono text-[var(--cu-text-muted)] tabular-nums">
                              {estLabel}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void onToggleTaskInDailyPlan(item.task.id)}
                        aria-label={isRtl ? 'إضافة لقائمة اليوم' : 'Add to Today'}
                        className="w-7 h-7 rounded-md border border-amber-500/35 bg-amber-500/12 hover:bg-amber-500 hover:text-white text-amber-700 dark:text-amber-300 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )
        ) : snapshot.dueTodayOrOverdueTasks.length === 0 ? (
          <p className="m-0 py-3 px-2 text-center text-[11.5px] text-[var(--cu-text-muted)]">
            {isRtl ? 'كل المهام المستحقة اليوم مضافة بالفعل.' : 'All due tasks are already planned.'}
          </p>
        ) : (
          <>
            <div className="flex items-center justify-between gap-1.5 px-0.5">
              <span className="text-[10.5px] font-semibold text-[var(--cu-text-muted)]">
                {isRtl ? 'مستحقة اليوم أو متأخرة' : 'Due today or overdue'}
              </span>
              <button
                type="button"
                onClick={() =>
                  void onAddTasksToDailyPlan(
                    snapshot.dueTodayOrOverdueTasks.map((i) => i.task.id)
                  )
                }
                className="min-h-7 md:min-h-6 px-2 rounded-md border border-[var(--cu-accent)]/40 bg-[var(--cu-accent-soft)] hover:bg-[var(--cu-accent)] hover:text-white text-[var(--cu-accent)] text-[10.5px] font-bold cursor-pointer transition-colors shrink-0"
              >
                {isRtl ? 'إضافة الكل' : 'Add all'}
              </button>
            </div>
            <div className="space-y-1.5">
              {snapshot.dueTodayOrOverdueTasks.map((item) => {
                const relDue = formatRelativeDueDate(
                  item.task.dueDate,
                  dir,
                  false,
                  snapshot.todayStr
                );
                return (
                  <div
                    key={item.task.id}
                    className="flex items-start justify-between gap-2 px-2.5 py-2 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)]/55"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <button
                        type="button"
                        dir="auto"
                        onClick={() => onSelectTask(item.task.id)}
                        className="text-start text-xs font-bold text-[var(--cu-text-primary)] hover:text-[var(--cu-accent)] cursor-pointer break-words leading-snug block"
                      >
                        {item.task.title}
                      </button>
                      <div className="flex flex-wrap items-center gap-1">
                        {relDue.label && (
                          <span
                            className={cn(
                              'px-1.5 py-0.5 rounded-sm border text-[9.5px] font-semibold tabular-nums',
                              relDue.tone === 'overdue'
                                ? 'border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                : 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                            )}
                          >
                            {relDue.label}
                          </span>
                        )}
                        <OriginChip item={item} className="max-w-[165px]" />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onToggleTaskInDailyPlan(item.task.id)}
                      aria-label={isRtl ? 'إضافة لقائمة اليوم' : 'Add to Today'}
                      className="w-7 h-7 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:border-amber-500/50 hover:text-amber-600 dark:hover:text-amber-400 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </section>
  );

  const railToggleIcon = isRtl
    ? sideRailOpen
      ? <PanelLeftClose className="w-3.5 h-3.5" />
      : <PanelLeftOpen className="w-3.5 h-3.5" />
    : sideRailOpen
    ? <PanelRightClose className="w-3.5 h-3.5" />
    : <PanelRightOpen className="w-3.5 h-3.5" />;

  const handleSelectMainTab = (id: DailyMainTab) => {
    setActiveTab(id);
    if (id === 'completed') {
      setContextFilter('all');
    }
  };

  const renderTabButton = (
    id: DailyMainTab,
    label: string,
    count: number,
    mobileOnly = false
  ) => {
    const active = activeTab === id;
    return (
      <button
        key={id}
        type="button"
        role="tab"
        aria-selected={active}
        onClick={() => handleSelectMainTab(id)}
        className={cn(
          'min-h-8 md:min-h-7 px-2.5 rounded-md text-xs font-bold items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors shrink-0',
          mobileOnly ? (sideRailOpen ? 'inline-flex lg:hidden' : 'inline-flex') : 'inline-flex',
          active
            ? 'bg-[var(--cu-bg-surface)] text-[var(--cu-text-primary)] shadow-xs border border-[var(--cu-border)]'
            : 'text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] border border-transparent'
        )}
      >
        <span>{label}</span>
        <span
          className={cn(
            'text-[10.5px] font-mono tabular-nums px-1 py-0.5 rounded leading-none',
            active
              ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
              : 'bg-black/[0.04] dark:bg-white/[0.06] text-[var(--cu-text-muted)]'
          )}
        >
          {count}
        </span>
      </button>
    );
  };

  return (
    <div dir={dir} className="flex-1 min-h-0 overflow-y-auto bg-[var(--cu-bg-app)]">
      <div className="max-w-7xl mx-auto px-3 sm:px-5 py-4 sm:py-5 pb-20">
        <div
          className={cn(
            'grid grid-cols-1 gap-4 items-start',
            sideRailOpen ? 'lg:grid-cols-[minmax(0,1fr)_340px]' : 'max-w-4xl mx-auto'
          )}
        >
          {/* Main Column */}
          <div className="min-w-0 space-y-3">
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
                  {/* Manual vs By Space segmented control */}
                  {activeTab === 'active' && (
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
                        {isRtl ? 'ترتيب يدوي' : 'Manual'}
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
                  )}

                  <button
                    type="button"
                    data-preserve-white
                    onClick={() => setPickerOpen(true)}
                    className="min-h-9 md:min-h-8 px-3 rounded-lg bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-on-accent text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
                  >
                    <ListChecks className="w-3.5 h-3.5" />
                    <span>{isRtl ? 'التقاط من مساحاتك' : 'Pick from Spaces'}</span>
                  </button>

                  {/* Optional Desktop Side Rail toggle */}
                  <button
                    type="button"
                    onClick={handleToggleSideRail}
                    aria-pressed={sideRailOpen}
                    aria-label={
                      sideRailOpen
                        ? isRtl ? 'إخفاء الشريط الجانبي لليوم' : 'Hide side rail'
                        : isRtl ? 'إظهار الشريط الجانبي لليوم' : 'Show side rail'
                    }
                    title={
                      sideRailOpen
                        ? isRtl ? 'إخفاء الشريط الجانبي' : 'Hide side rail'
                        : isRtl ? 'إظهار الشريط الجانبي' : 'Show side rail'
                    }
                    className="hidden lg:inline-flex relative h-8 px-2 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] items-center gap-1 cursor-pointer transition-colors"
                  >
                    {railToggleIcon}
                    {!sideRailOpen && snapshot.waitingCount + suggestionsCount > 0 && (
                      <span className="text-[10px] font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400">
                        {snapshot.waitingCount + suggestionsCount}
                      </span>
                    )}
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

                  {snapshot.essentialCount > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300 font-bold tabular-nums">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-500 shrink-0" />
                      <span>
                        {isRtl
                          ? `${snapshot.essentialCount} أساسية`
                          : `${snapshot.essentialCount} key`}
                      </span>
                    </span>
                  )}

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

            {/* Top Main Tabs + Quick Context Filter Strip (Zero stacked collapses!) */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label={isRtl ? 'أقسام قائمة اليوم' : 'Daily list sections'}
                className="inline-flex items-center gap-1 p-1 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)] overflow-x-auto max-w-full no-scrollbar"
              >
                {renderTabButton('active', isRtl ? 'الآن' : 'Now', snapshot.activeCount)}
                {renderTabButton('waiting', isRtl ? 'بانتظار' : 'Waiting', snapshot.waitingCount, true)}
                {renderTabButton('completed', isRtl ? 'تم إنجازه' : 'Done', snapshot.completedCount)}
                {renderTabButton('suggestions', isRtl ? 'مقترحات' : 'Ideas', suggestionsCount, true)}
              </div>

              {(activeTab === 'active' || activeTab === 'completed') && currentTabBaseItems.length > 0 && (
                <div className="inline-flex items-center gap-1 shrink-0">
                  {(
                    [
                      { id: 'all' as WorkDailyContextFilter, label: isRtl ? 'الكل' : 'All', count: contextCounts.all },
                      { id: 'work' as WorkDailyContextFilter, label: isRtl ? 'العمل' : 'Work', count: contextCounts.work },
                      { id: 'personal' as WorkDailyContextFilter, label: isRtl ? 'شخصي' : 'Personal', count: contextCounts.personal },
                    ]
                  ).map((pill) => {
                    const selected = contextFilter === pill.id;
                    return (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => setContextFilter(pill.id)}
                        className={cn(
                          'min-h-7 px-2.5 rounded-full border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors',
                          selected
                            ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                            : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                        )}
                      >
                        <span>{pill.label}</span>
                        <span className="text-[10px] font-mono tabular-nums opacity-75">
                          {pill.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Active Tab Body */}
            {activeTab === 'active' && (
              <section className="space-y-2">
                {snapshot.totalCount === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)] px-5 py-9 text-center space-y-3">
                    <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/25 text-amber-500 flex items-center justify-center mx-auto">
                      <Sun className="w-6 h-6" />
                    </div>
                    <div className="space-y-1 max-w-md mx-auto">
                      <h2 className="m-0 text-sm font-extrabold text-[var(--cu-text-primary)]">
                        {isRtl ? 'قائمة يومك فاضية وجاهزة للتخطيط' : 'Your daily list is clean and ready'}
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
                ) : visibleActiveItems.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--cu-border)] bg-[var(--cu-bg-surface)] px-4 py-7 text-center text-xs text-[var(--cu-text-muted)]">
                    {snapshot.activeCount === 0
                      ? isRtl
                        ? 'أحسنت! لا توجد مهام نشطة متبقية الآن.'
                        : 'Great job! No active tasks left right now.'
                      : isRtl
                      ? 'لا توجد مهام مطابقة للفلتر أو البحث الحالي.'
                      : 'No tasks match the current filter or search.'}
                  </div>
                ) : grouping === 'manual' ? (() => {
                  const renderDailyRow = (
                    item: WorkDailyPlanItem,
                    orderNumber: number,
                    canDrag: boolean
                  ) => (
                    <DailyTaskRow
                      key={item.task.id}
                      item={item}
                      dir={dir}
                      orderNumber={orderNumber}
                      dndEnabled={canDrag}
                      todayStr={snapshot.todayStr}
                      projects={projects}
                      folders={folders}
                      workstreams={workstreams}
                      statusStore={statusStore}
                      focusedTaskId={focusedTaskId}
                      activeFocusStartedAt={focusedTaskId === item.task.id ? activeFocusStartedAt : null}
                      elapsedSeconds={elapsedSeconds}
                      onSelectTask={onSelectTask}
                      onPatchTask={onPatchTask}
                      onChangeTaskStatus={onChangeTaskStatus}
                      onToggleFocus={onToggleFocus}
                      onOpenTaskMenu={onOpenTaskMenu}
                      onToggleEssential={onToggleEssential}
                      onRemoveTaskFromDailyPlan={onRemoveTaskFromDailyPlan}
                      onNavigateToOrigin={onNavigateToOrigin}
                    />
                  );

                  if (essentialActiveItems.length === 0) {
                    return (
                      <DndContext
                        sensors={sensors}
                        collisionDetection={closestCenter}
                        onDragEnd={(e) => handleGroupDragEnd(e, regularActiveIds)}
                      >
                        <SortableContext
                          items={regularActiveIds}
                          strategy={verticalListSortingStrategy}
                        >
                          <div className="space-y-1.5">
                            {regularActiveItems.map((item, idx) =>
                              renderDailyRow(item, idx + 1, regularDndEnabled)
                            )}
                          </div>
                        </SortableContext>
                      </DndContext>
                    );
                  }

                  return (
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5 px-1">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-500 shrink-0" />
                          <span className="text-[11px] font-extrabold text-amber-700 dark:text-amber-300">
                            {isRtl ? 'المميزة الآن' : 'Focus Now'}
                          </span>
                          <span className="text-[10px] font-mono tabular-nums text-[var(--cu-text-muted)]">
                            ({essentialActiveItems.length})
                          </span>
                        </div>
                        <DndContext
                          sensors={sensors}
                          collisionDetection={closestCenter}
                          onDragEnd={(e) => handleGroupDragEnd(e, essentialActiveIds)}
                        >
                          <SortableContext
                            items={essentialActiveIds}
                            strategy={verticalListSortingStrategy}
                          >
                            <div className="space-y-1.5">
                              {essentialActiveItems.map((item, idx) =>
                                renderDailyRow(item, idx + 1, essentialDndEnabled)
                              )}
                            </div>
                          </SortableContext>
                        </DndContext>
                      </div>

                      {regularActiveItems.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2 px-1 pt-0.5">
                            <span className="text-[11px] font-bold text-[var(--cu-text-muted)] shrink-0">
                              {isRtl ? 'باقي مهام اليوم' : 'Rest of today'}
                            </span>
                            <span className="text-[10px] font-mono tabular-nums text-[var(--cu-text-muted)] shrink-0">
                              ({regularActiveItems.length})
                            </span>
                            <span className="flex-1 h-px bg-[var(--cu-border)]/80" />
                          </div>
                          <DndContext
                            sensors={sensors}
                            collisionDetection={closestCenter}
                            onDragEnd={(e) => handleGroupDragEnd(e, regularActiveIds)}
                          >
                            <SortableContext
                              items={regularActiveIds}
                              strategy={verticalListSortingStrategy}
                            >
                              <div className="space-y-1.5">
                                {regularActiveItems.map((item, idx) =>
                                  renderDailyRow(
                                    item,
                                    essentialActiveItems.length + idx + 1,
                                    regularDndEnabled
                                  )
                                )}
                              </div>
                            </SortableContext>
                          </DndContext>
                        </div>
                      )}
                    </div>
                  );
                })() : (
                  <div className="space-y-3">
                    {groupedByWorkstream.map((group) => (
                      <div key={group.id} className="space-y-1.5">
                        <div className="flex items-center gap-2 px-1">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: group.color }}
                          />
                          <bdi className="text-xs font-extrabold text-[var(--cu-text-primary)]">
                            {group.label}
                          </bdi>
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
                              activeFocusStartedAt={focusedTaskId === item.task.id ? activeFocusStartedAt : null}
                              elapsedSeconds={elapsedSeconds}
                              onSelectTask={onSelectTask}
                              onPatchTask={onPatchTask}
                              onChangeTaskStatus={onChangeTaskStatus}
                              onToggleFocus={onToggleFocus}
                              onOpenTaskMenu={onOpenTaskMenu}
                              onToggleEssential={onToggleEssential}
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
                  className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-dashed border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)]/70 focus-within:border-[var(--cu-accent)] focus-within:bg-[var(--cu-bg-surface)] transition-colors"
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
                  {activeWorkstreamsList.length > 0 && (
                    <WorkCompactSelect
                      dir={dir}
                      align="end"
                      value={quickWorkstreamId}
                      onChange={setQuickWorkstreamId}
                      options={quickSpaceOptions}
                      searchable={activeWorkstreamsList.length > 6}
                      menuWidth={220}
                      disabled={quickBusy}
                      ariaLabel={isRtl ? 'اختر مساحة المهمة' : 'Select task Space'}
                      className="w-auto h-7 min-h-7 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:border-[var(--cu-accent)]/50 text-[11px] font-semibold shrink-0"
                      renderTrigger={() => (
                        <span className="inline-flex items-center gap-1.5 max-w-[130px] text-[var(--cu-text-secondary)]">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{
                              backgroundColor: selectedQuickSpace?.color ?? '#94a3b8',
                            }}
                          />
                          <bdi className="truncate">
                            {selectedQuickSpace?.name ?? (isRtl ? 'المساحة' : 'Space')}
                          </bdi>
                        </span>
                      )}
                    />
                  )}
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
            )}

            {/* Completed Tab Body */}
            {activeTab === 'completed' && (
              <section className="space-y-1.5">
                {visibleCompletedItems.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--cu-border)] bg-[var(--cu-bg-surface)] px-4 py-8 text-center text-xs text-[var(--cu-text-muted)]">
                    {snapshot.completedCount === 0
                      ? isRtl
                        ? 'لم تُنجز أي مهمة من قائمة اليوم بعد.'
                        : 'No completed tasks yet today.'
                      : isRtl
                      ? 'لا توجد مهام منجزة مطابقة للفلتر الحالي.'
                      : 'No completed tasks match the current filter.'}
                  </div>
                ) : (
                  visibleCompletedItems.map((item) => (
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
                      activeFocusStartedAt={focusedTaskId === item.task.id ? activeFocusStartedAt : null}
                      elapsedSeconds={elapsedSeconds}
                      onSelectTask={onSelectTask}
                      onPatchTask={onPatchTask}
                      onChangeTaskStatus={onChangeTaskStatus}
                      onToggleFocus={onToggleFocus}
                      onOpenTaskMenu={onOpenTaskMenu}
                      onToggleEssential={onToggleEssential}
                      onRemoveTaskFromDailyPlan={onRemoveTaskFromDailyPlan}
                      onNavigateToOrigin={onNavigateToOrigin}
                    />
                  ))
                )}
              </section>
            )}

            {/* Mobile / Collapsed-Rail Waiting Tab */}
            {activeTab === 'waiting' && (
              <div className={cn(sideRailOpen && 'lg:hidden')}>
                {renderWaitingCard()}
              </div>
            )}

            {/* Mobile / Collapsed-Rail Suggestions Tab */}
            {activeTab === 'suggestions' && (
              <div className={cn(sideRailOpen && 'lg:hidden')}>
                {renderSuggestionsCard()}
              </div>
            )}
          </div>

          {/* Sticky Desktop Side Rail */}
          {sideRailOpen && (
            <aside className="hidden lg:block lg:sticky lg:top-4 space-y-3">
              {renderWaitingCard()}
              {renderSuggestionsCard()}
            </aside>
          )}
        </div>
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
            {hasSharedOpenTasks && (
              <button
                type="button"
                onClick={() => setPickerWsFilter('__shared__')}
                className={cn(
                  'min-h-8 md:min-h-7 px-2.5 rounded-full border text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors',
                  pickerWsFilter === '__shared__'
                    ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                    : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                )}
              >
                <Users className="w-3 h-3 shrink-0" />
                <span>{isRtl ? 'المشتركة معي' : 'Shared with me'}</span>
              </button>
            )}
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
                <bdi className="max-w-[120px] truncate">{ws.name}</bdi>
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
                  {ws.isShared ? (
                    <Users className="w-3.5 h-3.5 text-[var(--cu-accent)] shrink-0" />
                  ) : (
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: ws.color }}
                    />
                  )}
                  <bdi>{ws.name}</bdi>
                </div>

                {ws.projects.map((proj) => (
                  <div key={proj.id} className="space-y-1 ps-2">
                    <div className="text-[11px] font-bold text-[var(--cu-text-muted)]">
                      <bdi>{proj.title}</bdi>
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
