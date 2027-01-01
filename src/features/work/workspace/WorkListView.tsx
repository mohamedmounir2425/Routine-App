import React, { useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CornerDownRight,
  ListTree,
  MoreHorizontal,
  Paperclip,
  Pause,
  Play,
  Plus,
  Star,
  Sun,
  Trash2,
} from 'lucide-react';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { WorkLiveElapsedTimer } from './WorkLiveElapsedTimer';
import { cn } from '../../../lib/utils';
import type {
  LifeProject,
  LifeTask,
  TaskSubtask,
  WorkCustomFieldDef,
  Workstream,
} from '../../../types';
import {
  formatCurrencyCompact,
  formatMinutesCompact,
} from '../design/clickupTokens';
import { normalizeTaskStatus } from '../focus/focusEngine';
import type { WorkAssigneeOption } from './WorkAssigneePopover';
import { WorkMobileTaskCard } from './WorkMobileTaskCard';
import { WorkCustomFieldBadges } from './WorkCustomFieldBadges';
import {
  WorkQuickAddRow,
  WorkTaskFieldCell,
  WorkTaskStatusSquare,
  type QuickAddSubmitPayload,
} from './WorkTaskCellControls';
import { getColumnWidthClass } from './workTaskCellHelpers';
import { WORK_COLUMN_MAP, type WorkViewConfig } from './workViewPrefs';
import {
  getContrastInkClass,
  inferStatusCategory,
  type WorkCustomStatus,
} from './workStatusConfig';
import { WorkStatusIcon } from './WorkStatusIcon';
import {
  buildProjectMap,
  buildWorkstreamMap,
  getChecklistStats,
  getSubtaskStats,
  type WorkListGroupBy,
  type WorkTaskGroup,
} from './workWorkspaceEngine';

interface WorkListViewProps {
  dir?: 'ltr' | 'rtl';
  groups: WorkTaskGroup[];
  allTasks: LifeTask[];
  groupBy: WorkListGroupBy;
  viewConfig: WorkViewConfig;
  showClosedSubtasks?: boolean;
  projects: LifeProject[];
  workstreams: Workstream[];
  assigneeOptions: WorkAssigneeOption[];
  availableTags: string[];
  statusList?: WorkCustomStatus[];
  taskStatusOverrides?: Record<string, string>;
  onChangeTaskStatus?: (taskId: string, status: WorkCustomStatus) => Promise<void>;
  focusedTaskId: string | null;
  activeFocusStartedAt?: string | null;
  elapsedSeconds?: number;
  onSelectTask: (taskId: string) => void;
  onPatchTask: (taskId: string, patch: Partial<LifeTask>, promptWaiting?: boolean) => Promise<void>;
  onQuickAdd: (payload: QuickAddSubmitPayload) => Promise<void>;
  onToggleFocus: (taskId: string) => Promise<void>;
  onAddSubtask: (taskId: string, title: string) => Promise<void>;
  onToggleSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  onDeleteSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  onOpenTaskMenu?: (task: LifeTask, position: { x: number; y: number }) => void;
  onCreateExternalAssignee?: (name: string) => WorkAssigneeOption;
  onRemoveExternalAssignee?: (id: string) => void;
  selectedTaskIds?: Set<string>;
  onToggleSelectTask?: (taskId: string) => void;
  onToggleSelectAll?: (taskIds: string[]) => void;
  renamingTaskId?: string | null;
  onCommitRename?: (taskId: string, nextTitle: string) => Promise<void>;
  onCancelRename?: () => void;
  dailyPlanTaskIds?: Set<string>;
  onToggleDailyPlan?: (taskId: string) => void;
  readOnly?: boolean;
  customFields?: WorkCustomFieldDef[];
}

type FlatRow =
  | { kind: 'group_header'; key: string; group: WorkTaskGroup }
  | { kind: 'task'; key: string; group: WorkTaskGroup; task: LifeTask }
  | { kind: 'subtask'; key: string; group: WorkTaskGroup; task: LifeTask; subtask: TaskSubtask; separate?: boolean }
  | { kind: 'quick_add'; key: string; group: WorkTaskGroup };

export const WorkListView: React.FC<WorkListViewProps> = React.memo(({
  dir = 'ltr',
  groups,
  allTasks,
  groupBy,
  viewConfig,
  showClosedSubtasks = false,
  projects,
  workstreams,
  assigneeOptions,
  availableTags,
  statusList,
  taskStatusOverrides,
  onChangeTaskStatus,
  focusedTaskId,
  activeFocusStartedAt = null,
  elapsedSeconds = 0,
  onSelectTask,
  onPatchTask,
  onQuickAdd,
  onToggleFocus,
  onAddSubtask,
  onToggleSubtask,
  onDeleteSubtask,
  onOpenTaskMenu,
  onCreateExternalAssignee,
  onRemoveExternalAssignee,
  selectedTaskIds,
  onToggleSelectTask,
  onToggleSelectAll,
  renamingTaskId = null,
  onCommitRename,
  onCancelRename,
  dailyPlanTaskIds,
  onToggleDailyPlan,
  readOnly = false,
  customFields = [],
}) => {
  const isMobile = useIsMobile();
  const isRtl = dir === 'rtl';
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => new Set());
  const [toggledTaskIds, setToggledTaskIds] = useState<Set<string>>(() => new Set());
  const [subtaskDrafts, setSubtaskDrafts] = useState<Record<string, string>>({});
  const [renameDraft, setRenameDraft] = useState('');
  const scrollParentRef = useRef<HTMLDivElement | null>(null);

  const startRenameDraft = (task: LifeTask) => setRenameDraft(task.title);
  const renderTitleInput = (task: LifeTask) => (
    <input
      type="text"
      dir={renameDraft ? 'auto' : dir}
      autoFocus
      value={renameDraft}
      onFocus={(e) => {
        if (!renameDraft) startRenameDraft(task);
        const el = e.currentTarget;
        requestAnimationFrame(() => {
          const len = el.value.length;
          try {
            el.setSelectionRange(len, len);
          } catch {
            // ignore
          }
        });
      }}
      onChange={(e) => setRenameDraft(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      onBlur={() => {
        const trimmed = renameDraft.trim();
        setRenameDraft('');
        if (trimmed && trimmed !== task.title) void onCommitRename?.(task.id, trimmed);
        else onCancelRename?.();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
          e.preventDefault();
          const trimmed = renameDraft.trim();
          setRenameDraft('');
          if (trimmed && trimmed !== task.title) void onCommitRename?.(task.id, trimmed);
          else onCancelRename?.();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          setRenameDraft('');
          onCancelRename?.();
        }
      }}
      className={cn(
        'flex-1 min-w-0 h-7 px-2 rounded-[var(--cu-radius-xs)] border border-[var(--cu-accent)] bg-[var(--cu-bg-input)] text-[12.5px] font-semibold text-[var(--cu-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--cu-accent)]/25',
        isRtl ? 'text-right' : 'text-left'
      )}
    />
  );

  const projectMap = useMemo(() => buildProjectMap(projects), [projects]);
  const workstreamMap = useMemo(() => buildWorkstreamMap(workstreams), [workstreams]);
  const taskMap = useMemo(() => new Map(allTasks.map((t) => [t.id, t])), [allTasks]);

  const toggleGroup = (key: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const isTaskExpanded = (task: LifeTask): boolean => {
    if (viewConfig.subtasksMode === 'separate') return false;
    const toggled = toggledTaskIds.has(task.id);
    if (viewConfig.subtasksMode === 'expanded') {
      return !toggled;
    }
    return toggled;
  };

  const toggleTaskExpand = (taskId: string) => {
    setToggledTaskIds((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  };

  const getVisibleSubtasks = (task: LifeTask): TaskSubtask[] => {
    const raw = task.subtasks ?? [];
    return showClosedSubtasks ? raw : raw.filter((s) => !s.isCompleted);
  };

  // Build flat row list to decide virtualization (> 150 rows)
  const flatRows = useMemo<FlatRow[]>(() => {
    const rows: FlatRow[] = [];
    for (const group of groups) {
      rows.push({ kind: 'group_header', key: `gh:${group.key}`, group });
      if (collapsedGroups.has(group.key)) continue;
      for (const task of group.tasks) {
        rows.push({ kind: 'task', key: `t:${group.key}:${task.id}`, group, task });
        const visibleSubs = getVisibleSubtasks(task);
        if (viewConfig.subtasksMode === 'separate') {
          for (const st of visibleSubs) {
            rows.push({
              kind: 'subtask',
              key: `s-sep:${group.key}:${task.id}:${st.id}`,
              group,
              task,
              subtask: st,
              separate: true,
            });
          }
        } else if (isTaskExpanded(task)) {
          for (const st of visibleSubs) {
            rows.push({
              kind: 'subtask',
              key: `s:${group.key}:${task.id}:${st.id}`,
              group,
              task,
              subtask: st,
            });
          }
        }
      }
      if (!readOnly) {
        rows.push({ kind: 'quick_add', key: `qa:${group.key}`, group });
      }
    }
    return rows;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups, collapsedGroups, toggledTaskIds, viewConfig.subtasksMode, showClosedSubtasks, readOnly]);

  const shouldVirtualize = flatRows.length > 150;
  const virtualizer = useVirtualizer({
    count: shouldVirtualize ? flatRows.length : 0,
    getScrollElement: () => scrollParentRef.current,
    estimateSize: () => (isMobile ? 96 : 38),
    overscan: 12,
  });

  const renderGroupHeader = (group: WorkTaskGroup) => {
    const isCollapsed = collapsedGroups.has(group.key);
    return (
      <div className="min-h-11 md:min-h-9 px-2.5 flex items-center justify-between gap-2 border-b border-[var(--cu-border)] bg-[var(--cu-bg-surface)]">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => toggleGroup(group.key)}
            className="min-w-11 min-h-11 md:min-w-6 md:min-h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer shrink-0"
            aria-label={isCollapsed ? (isRtl ? 'توسيع' : 'Expand') : isRtl ? 'طي' : 'Collapse'}
          >
            {isCollapsed ? (
              dir === 'ltr' ? (
                <ChevronRight className="w-3.5 h-3.5" />
              ) : (
                <ChevronLeft className="w-3.5 h-3.5" />
              )
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          {groupBy === 'status' ? (
            <span
              className={cn('h-5 px-2 rounded-[4px] text-[10.5px] font-extrabold tracking-wide inline-flex items-center gap-1.5 shrink-0', getContrastInkClass(group.color))}
              style={{ backgroundColor: group.color }}
            >
              <WorkStatusIcon
                category={group.statusCategory ?? inferStatusCategory(group.key, statusList)}
                onSolid
                size="xs"
              />
              <span dir="auto">{group.label}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--cu-text-primary)] truncate">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: group.color }}
              />
              <span dir="auto" className="truncate">
                {group.label}
              </span>
            </span>
          )}

          <span className="text-[11px] font-mono tabular-nums text-[var(--cu-text-muted)] px-1">
            {group.tasks.length}
          </span>

          {onToggleSelectAll && group.tasks.length > 0 && !readOnly && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSelectAll(group.tasks.map((t) => t.id));
              }}
              aria-label={isRtl ? 'تحديد مهام المجموعة' : 'Select group tasks'}
              className="ms-1 px-1.5 h-5 rounded text-[10px] font-semibold text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] hover:bg-[var(--cu-accent-soft)] cursor-pointer transition-colors"
            >
              {group.tasks.every((t) => selectedTaskIds?.has(t.id))
                ? isRtl ? 'إلغاء' : 'Deselect'
                : isRtl ? 'تحديد الكل' : 'Select all'}
            </button>
          )}
        </div>

        {/* Flexible Desktop Column Headers */}
        {!isCollapsed && !isMobile && (
          <div className="hidden md:flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)] shrink-0">
            {viewConfig.visibleColumns.map((colId) => {
              const meta = WORK_COLUMN_MAP[colId];
              return (
                <span key={colId} className={cn('px-1 truncate text-start', getColumnWidthClass(colId))}>
                  {isRtl ? meta.labelAr : meta.labelEn}
                </span>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderTaskRow = (task: LifeTask) => {
    const status = normalizeTaskStatus(task);
    const isDone = status === 'DONE';
    const isFocused = focusedTaskId === task.id;
    const subStats = getSubtaskStats(task);
    const clStats = getChecklistStats(task);
    const expanded = isTaskExpanded(task);
    const rawTaskFields =
      (task.projectId ? projectMap.get(task.projectId)?.customFields : undefined) ?? customFields;
    const taskCustomFields = rawTaskFields.filter(
      (f) => !(viewConfig.hiddenCustomFieldIds ?? []).includes(f.id)
    );

    // Mobile (< md) unified ClickUp Board-style card
    if (isMobile) {
      return (
        <div className="mx-2 my-1.5">
          <WorkMobileTaskCard
            task={task}
            dir={dir}
            readOnly={readOnly}
            wrapText={viewConfig.wrapText}
            showSubtaskToggle={viewConfig.subtasksMode !== 'separate'}
            assigneeOptions={assigneeOptions}
            availableTags={availableTags}
            statusList={statusList}
            taskStatusOverrides={taskStatusOverrides}
            onChangeTaskStatus={onChangeTaskStatus}
            onSelectTask={onSelectTask}
            onPatchTask={onPatchTask}
            onOpenTaskMenu={onOpenTaskMenu}
            onToggleExpandSubtasks={() => toggleTaskExpand(task.id)}
            isFocused={isFocused}
            activeFocusStartedAt={isFocused ? activeFocusStartedAt : null}
            elapsedSeconds={elapsedSeconds}
            onToggleFocus={onToggleFocus}
            isInDailyPlan={dailyPlanTaskIds?.has(task.id)}
            onToggleDailyPlan={onToggleDailyPlan}
            customFields={taskCustomFields}
            renamingContent={renamingTaskId === task.id ? renderTitleInput(task) : undefined}
          />
        </div>
      );
    }

    // Desktop (>= md) compact ClickUp row
    return (
      <div
        onContextMenu={(e) => {
          if (!onOpenTaskMenu) return;
          e.preventDefault();
          onOpenTaskMenu(task, { x: e.clientX, y: e.clientY });
        }}
        className={cn(
          'group min-h-9 px-2.5 flex items-center justify-between gap-2 border-b border-[var(--cu-border)] transition-colors',
          isFocused
            ? 'bg-[var(--cu-status-done-soft)]/50'
            : 'hover:bg-[var(--cu-bg-surface-hover)]'
        )}
      >
        <div className="flex items-center gap-1.5 min-w-[200px] flex-1 py-1">
          <button
            type="button"
            onClick={() => toggleTaskExpand(task.id)}
            className={cn(
              'w-5 h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] shrink-0 cursor-pointer transition-opacity',
              subStats.total > 0 || expanded ? 'opacity-100' : 'opacity-0 group-hover:opacity-60',
              viewConfig.subtasksMode === 'separate' && 'invisible'
            )}
            aria-label={isRtl ? 'المهام الفرعية' : 'Subtasks'}
          >
            {expanded ? (
              <ChevronDown className="w-3 h-3" />
            ) : dir === 'ltr' ? (
              <ChevronRight className="w-3 h-3" />
            ) : (
              <ChevronLeft className="w-3 h-3" />
            )}
          </button>

          <WorkTaskStatusSquare
            task={task}
            dir={dir}
            readOnly={readOnly}
            statusList={statusList}
            taskStatusOverrides={taskStatusOverrides}
            onChangeTaskStatus={onChangeTaskStatus}
            onPatchTask={onPatchTask}
          />

          {onToggleSelectTask && !readOnly && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSelectTask(task.id);
              }}
              aria-label={
                selectedTaskIds?.has(task.id)
                  ? isRtl ? 'إلغاء تحديد المهمة' : 'Deselect task'
                  : isRtl ? 'تحديد المهمة' : 'Select task'
              }
              aria-pressed={Boolean(selectedTaskIds?.has(task.id))}
              className={cn(
                'w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 cursor-pointer transition-all',
                selectedTaskIds?.has(task.id)
                  ? 'opacity-100 bg-[var(--cu-accent)] border-[var(--cu-accent)] text-white'
                  : (selectedTaskIds?.size ?? 0) > 0
                  ? 'opacity-100 border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)]'
                  : 'opacity-0 group-hover:opacity-100 border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] hover:border-[var(--cu-accent)]'
              )}
            >
              {selectedTaskIds?.has(task.id) && <Check className="w-3 h-3" strokeWidth={2.5} />}
            </button>
          )}

          {renamingTaskId === task.id ? (
            renderTitleInput(task)
          ) : (
            <button
              type="button"
              onClick={() => onSelectTask(task.id)}
              className={cn(
                'flex items-center justify-start text-[12.5px] font-semibold text-start cursor-pointer hover:text-[var(--cu-accent)] transition-colors min-w-0 max-w-full',
                isDone ? 'line-through text-[var(--cu-text-muted)]' : 'text-[var(--cu-text-primary)]'
              )}
            >
              <span
                dir="auto"
                className={cn(viewConfig.wrapText ? 'whitespace-normal break-words' : 'truncate')}
              >
                {task.title}
              </span>
            </button>
          )}

          {subStats.total > 0 && viewConfig.subtasksMode !== 'separate' && (
            <button
              type="button"
              onClick={() => toggleTaskExpand(task.id)}
              className="px-1.5 py-0.5 rounded-md text-[10.5px] tabular-nums text-[var(--cu-text-muted)] bg-[var(--cu-bg-app)] border border-[var(--cu-border)] flex items-center gap-0.5 shrink-0 cursor-pointer hover:border-[var(--cu-border-strong)]"
            >
              <ListTree className="w-2.5 h-2.5" strokeWidth={1.75} />
              <span>
                {subStats.completed}/{subStats.total}
              </span>
            </button>
          )}

          {clStats.total > 0 && (
            <span className="px-1.5 py-0.5 rounded-md text-[10.5px] tabular-nums text-[var(--cu-text-muted)] bg-[var(--cu-bg-app)] border border-[var(--cu-border)] flex items-center gap-0.5 shrink-0">
              <CheckSquare className="w-2.5 h-2.5" strokeWidth={1.75} />
              <span>
                {clStats.completed}/{clStats.total}
              </span>
            </span>
          )}

          {(task.attachments ?? []).length > 0 && (
            <span className="px-1.5 py-0.5 rounded-md text-[10.5px] tabular-nums text-[var(--cu-text-muted)] bg-[var(--cu-bg-app)] border border-[var(--cu-border)] flex items-center gap-0.5 shrink-0">
              <Paperclip className="w-2.5 h-2.5" strokeWidth={1.75} />
              <span>{(task.attachments ?? []).length}</span>
            </span>
          )}

          {taskCustomFields.length > 0 && (
            <WorkCustomFieldBadges
              task={task}
              fields={taskCustomFields}
              dir={dir}
              maxVisible={2}
              compact
              className="hidden lg:flex shrink min-w-0"
            />
          )}

          {onToggleDailyPlan && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleDailyPlan(task.id);
              }}
              aria-label={
                dailyPlanTaskIds?.has(task.id)
                  ? isRtl ? 'إزالة من قائمة اليوم' : "Remove from Today's List"
                  : isRtl ? 'إضافة لقائمة اليوم' : "Add to Today's List"
              }
              title={
                dailyPlanTaskIds?.has(task.id)
                  ? isRtl ? 'إزالة من قائمة اليوم' : "Remove from Today's List"
                  : isRtl ? 'إضافة لقائمة اليوم' : "Add to Today's List"
              }
              className={cn(
                'w-5 h-5 rounded flex items-center justify-center shrink-0 cursor-pointer transition-all',
                dailyPlanTaskIds?.has(task.id)
                  ? 'text-amber-500 bg-amber-500/15 opacity-100'
                  : 'opacity-0 group-hover:opacity-80 focus-visible:opacity-100 text-[var(--cu-text-muted)] hover:text-amber-500 hover:bg-amber-500/10'
              )}
            >
              <Sun className="w-3 h-3" />
            </button>
          )}

          <button
            type="button"
            disabled={readOnly}
            onClick={(e) => {
              e.stopPropagation();
              void onPatchTask(task.id, { isFavorite: !task.isFavorite });
            }}
            aria-label={isRtl ? 'المفضلة' : 'Favorite'}
            className={cn(
              'w-5 h-5 rounded flex items-center justify-center shrink-0 cursor-pointer transition-opacity',
              task.isFavorite
                ? 'text-amber-400 opacity-100'
                : 'opacity-0 group-hover:opacity-75 text-[var(--cu-text-muted)] hover:text-amber-400'
            )}
          >
            <Star className={cn('w-3 h-3', task.isFavorite && 'fill-amber-400')} />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void onToggleFocus(task.id);
            }}
            className={cn(
              'h-[22px] rounded-full border inline-flex items-center gap-1 text-[10.5px] font-mono font-extrabold tracking-tight shrink-0 cursor-pointer transition-all',
              isFocused
                ? 'ps-1.5 pe-0.5 bg-rose-50 dark:bg-rose-500/15 border-rose-500/45 text-rose-600 dark:text-rose-300 shadow-[0_0_0_2px_rgba(244,63,94,0.1)] opacity-100'
                : 'px-1.5 rounded opacity-0 group-hover:opacity-100 bg-[var(--cu-bg-app)] border-[var(--cu-border)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-status-done)]'
            )}
            title={isFocused ? (isRtl ? 'إيقاف' : 'Pause') : isRtl ? 'تركيز' : 'Focus'}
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
                <span className="w-3.5 h-3.5 rounded-full bg-rose-500 text-white inline-flex items-center justify-center shrink-0">
                  <Pause className="w-2 h-2 fill-current" />
                </span>
              </>
            ) : (
              <Play className="w-2.5 h-2.5" />
            )}
          </button>

          {onOpenTaskMenu && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const rect = e.currentTarget.getBoundingClientRect();
                onOpenTaskMenu(task, { x: rect.left, y: rect.bottom + 4 });
              }}
              aria-label={isRtl ? 'خيارات المهمة' : 'Task options'}
              className="w-5 h-5 rounded opacity-0 group-hover:opacity-100 focus-visible:opacity-100 flex items-center justify-center shrink-0 text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer transition-opacity"
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Flexible Dynamic Columns */}
        <div className="flex items-center gap-2 shrink-0">
          {viewConfig.visibleColumns.map((colId) => (
            <div key={colId} className={cn('flex items-center min-w-0', getColumnWidthClass(colId))}>
              <WorkTaskFieldCell
                colId={colId}
                task={task}
                dir={dir}
                readOnly={readOnly}
                projectMap={projectMap}
                workstreamMap={workstreamMap}
                taskMap={taskMap}
                assigneeOptions={assigneeOptions}
                availableTags={availableTags}
                showTaskLocations={viewConfig.showTaskLocations}
                statusList={statusList}
                taskStatusOverrides={taskStatusOverrides}
                onChangeTaskStatus={onChangeTaskStatus}
                onPatchTask={onPatchTask}
                onSelectTask={onSelectTask}
                onToggleSubtask={onToggleSubtask}
                onAddSubtask={onAddSubtask}
                onCreateExternalAssignee={onCreateExternalAssignee}
                onRemoveExternalAssignee={onRemoveExternalAssignee}
              />
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderSubtaskRow = (task: LifeTask, st: TaskSubtask, separate = false) => (
    <div
      className={cn(
        'group/sub min-h-11 md:min-h-8 flex items-center justify-between gap-2 border-b border-[var(--cu-border)]/70',
        separate ? 'px-3 ps-8 bg-[var(--cu-bg-surface)]' : 'ps-10 pe-3 bg-[var(--cu-bg-app)]/55'
      )}
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {separate && <CornerDownRight className="w-3 h-3 text-[var(--cu-text-muted)] shrink-0" />}
        <button
          type="button"
          disabled={readOnly}
          onClick={() => void onToggleSubtask(task.id, st.id)}
          className="min-w-11 min-h-11 md:min-w-5 md:min-h-5 flex items-center justify-center shrink-0 cursor-pointer"
          aria-label={
            st.isCompleted
              ? isRtl ? 'إلغاء الإنجاز' : 'Mark incomplete'
              : isRtl ? 'إنجاز المهمة الفرعية' : 'Mark complete'
          }
        >
          <span
            className={cn(
              'w-4 h-4 md:w-3.5 md:h-3.5 rounded-[3px] border flex items-center justify-center transition-colors',
              st.isCompleted
                ? 'bg-[var(--cu-status-done)] border-[var(--cu-status-done)] text-white'
                : 'border-[var(--cu-border-strong)] hover:border-[var(--cu-accent)]'
            )}
          >
            {st.isCompleted && <Check className="w-2.5 h-2.5 stroke-[3]" />}
          </span>
        </button>
        <span
          dir="auto"
          className={cn(
            'text-xs md:text-[11.5px] min-w-0',
            viewConfig.wrapText ? 'whitespace-normal break-words' : 'truncate',
            st.isCompleted ? 'line-through text-[var(--cu-text-muted)]' : 'text-[var(--cu-text-secondary)]'
          )}
        >
          {st.title}
        </span>
        {separate && (
          <button
            type="button"
            dir="auto"
            onClick={() => onSelectTask(task.id)}
            className="px-1.5 py-0.5 rounded bg-[var(--cu-bg-app)] border border-[var(--cu-border)] text-[10px] text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] truncate max-w-[160px] shrink-0 cursor-pointer"
          >
            {task.title}
          </button>
        )}
      </div>
      {!readOnly && (
        <button
          type="button"
          onClick={() => void onDeleteSubtask(task.id, st.id)}
          className="min-w-11 min-h-11 md:min-w-6 md:min-h-6 rounded md:opacity-0 md:group-hover/sub:opacity-100 flex items-center justify-center text-[var(--cu-text-muted)] hover:text-danger-text cursor-pointer"
          aria-label={isRtl ? 'حذف المهمة الفرعية' : 'Delete subtask'}
        >
          <Trash2 className="w-3.5 h-3.5 md:w-3 md:h-3" />
        </button>
      )}
    </div>
  );

  // Virtualized path for very large lists (> 150 flattened rows)
  if (shouldVirtualize) {
    return (
      <div
        ref={scrollParentRef}
        dir={dir}
        className="flex-1 overflow-y-auto bg-[var(--cu-bg-app)] p-2 sm:p-3"
      >
        <div
          className="relative w-full rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] overflow-hidden"
          style={{ height: `${virtualizer.getTotalSize()}px` }}
        >
          {virtualizer.getVirtualItems().map((vItem) => {
            const row = flatRows[vItem.index];
            return (
              <div
                key={row.key}
                data-index={vItem.index}
                ref={virtualizer.measureElement}
                className="absolute top-0 start-0 w-full"
                style={{ transform: `translateY(${vItem.start}px)` }}
              >
                {row.kind === 'group_header' && renderGroupHeader(row.group)}
                {row.kind === 'task' && renderTaskRow(row.task)}
                {row.kind === 'subtask' && renderSubtaskRow(row.task, row.subtask, row.separate)}
                {row.kind === 'quick_add' && (
                  <WorkQuickAddRow
                    dir={dir}
                    groupKey={row.group.key}
                    statusColor={row.group.color}
                    assigneeOptions={assigneeOptions}
                    availableTags={availableTags}
                    onQuickAdd={onQuickAdd}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Standard semantic group sections (<= 150 rows)
  return (
    <div dir={dir} className="flex-1 overflow-y-auto bg-[var(--cu-bg-app)] p-2 sm:p-3 space-y-3">
      {groups.length === 0 ? (
        <div className="p-8 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-center text-xs text-[var(--cu-text-muted)]">
          {isRtl ? 'لا توجد مهام مطابقة للفلاتر الحالية.' : 'No tasks match the current filters.'}
        </div>
      ) : (
        groups.map((group) => {
          const isCollapsed = collapsedGroups.has(group.key);
          const showFooter = group.totalEstimatedMinutes > 0 || group.totalTrackedMinutes > 0;
          return (
            <section
              key={group.key}
              className="rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] overflow-hidden [container-type:inline-size]"
            >
              <div className="overflow-x-auto">
              <div className="md:min-w-max">
                {renderGroupHeader(group)}

              {!isCollapsed && (
                <div>
                  {group.tasks.map((task) => {
                    const visibleSubs = getVisibleSubtasks(task);
                    const expanded = isTaskExpanded(task);
                    return (
                      <React.Fragment key={task.id}>
                        {renderTaskRow(task)}

                        {viewConfig.subtasksMode === 'separate' &&
                          visibleSubs.map((st) => (
                            <React.Fragment key={st.id}>
                              {renderSubtaskRow(task, st, true)}
                            </React.Fragment>
                          ))}

                        {expanded && (
                          <div>
                            {visibleSubs.map((st) => (
                              <React.Fragment key={st.id}>
                                {renderSubtaskRow(task, st, false)}
                              </React.Fragment>
                            ))}
                            {!readOnly && (
                              <div className="min-h-11 md:min-h-8 flex items-center gap-2 bg-[var(--cu-bg-app)]/55 border-b border-[var(--cu-border)] ps-10 pe-3">
                                <Plus className="w-3 h-3 text-[var(--cu-text-muted)] shrink-0" />
                                <input
                                  type="text"
                                  dir={(subtaskDrafts[task.id] ?? '') ? 'auto' : dir}
                                  value={subtaskDrafts[task.id] ?? ''}
                                  onChange={(e) =>
                                    setSubtaskDrafts((prev) => ({
                                      ...prev,
                                      [task.id]: e.target.value,
                                    }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                                      e.preventDefault();
                                      const draft = (subtaskDrafts[task.id] ?? '').trim();
                                      if (!draft) return;
                                      setSubtaskDrafts((prev) => ({ ...prev, [task.id]: '' }));
                                      void onAddSubtask(task.id, draft);
                                    }
                                  }}
                                  placeholder={isRtl ? 'إضافة مهمة فرعية...' : 'Add subtask (Enter)...'}
                                  className={cn(
                                    'flex-1 min-h-9 md:min-h-7 bg-transparent text-xs md:text-[11px] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none',
                                    isRtl ? 'text-right' : 'text-left'
                                  )}
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}

                  {!readOnly && (
                    <div className="sticky start-0 z-[var(--z-sticky)] w-[100cqi] max-w-[100cqi]">
                      <WorkQuickAddRow
                        dir={dir}
                        groupKey={group.key}
                        statusColor={group.color}
                        assigneeOptions={assigneeOptions}
                        availableTags={availableTags}
                        onQuickAdd={onQuickAdd}
                      />
                    </div>
                  )}

                  {showFooter && (
                    <div className="h-7 px-3 flex items-center justify-end gap-3 text-[10px] font-mono tabular-nums text-[var(--cu-text-muted)] bg-[var(--cu-bg-app)]/40 rounded-b-lg">
                      <span>
                        {isRtl ? 'المسجّل' : 'Tracked'}:{' '}
                        <strong className="text-[var(--cu-text-secondary)]">
                          {formatMinutesCompact(group.totalTrackedMinutes)}
                        </strong>
                      </span>
                      {group.totalEstimatedMinutes > 0 && (
                        <span>
                          {isRtl ? 'المتوقع' : 'Est'}:{' '}
                          <strong className="text-[var(--cu-text-secondary)]">
                            {formatMinutesCompact(group.totalEstimatedMinutes)}
                          </strong>
                        </span>
                      )}
                      {group.totalBillableAmount > 0 && (
                        <span className="text-[var(--cu-status-done)] font-bold">
                          {formatCurrencyCompact(group.totalBillableAmount, group.currency)}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}
              </div>
              </div>
            </section>
          );
        })
      )}
    </div>
  );
});
WorkListView.displayName = 'WorkListView';
