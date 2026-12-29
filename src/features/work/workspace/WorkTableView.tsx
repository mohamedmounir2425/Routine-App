import React, { useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CornerDownRight,
  LayoutList,
  Maximize2,
  MoreHorizontal,
  Plus,
  Table2,
} from 'lucide-react';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { cn } from '../../../lib/utils';
import type { LifeProject, LifeTask, TaskSubtask, Workstream } from '../../../types';
import { normalizeTaskStatus } from '../focus/focusEngine';
import type { WorkAssigneeOption } from './WorkAssigneePopover';
import {
  WorkQuickAddRow,
  WorkTaskFieldCell,
  WorkTaskStatusSquare,
  type QuickAddSubmitPayload,
} from './WorkTaskCellControls';
import { getColumnWidthClass } from './workTaskCellHelpers';
import { WorkColumnsPopover } from './WorkViewToolbarControls';
import { WORK_COLUMN_MAP, type WorkColumnId, type WorkViewConfig } from './workViewPrefs';
import type { WorkCustomStatus } from './workStatusConfig';
import {
  buildProjectMap,
  buildWorkstreamMap,
  computeTaskAutoProgress,
  formatRelativeDueDate,
  type WorkListGroupBy,
  type WorkTaskGroup,
} from './workWorkspaceEngine';

interface WorkTableViewProps {
  dir?: 'ltr' | 'rtl';
  groups: WorkTaskGroup[];
  allTasks: LifeTask[];
  groupBy: WorkListGroupBy;
  viewConfig: WorkViewConfig;
  onChangeViewConfig: (patch: Partial<WorkViewConfig>) => void;
  showClosedSubtasks?: boolean;
  projects: LifeProject[];
  workstreams: Workstream[];
  assigneeOptions: WorkAssigneeOption[];
  availableTags: string[];
  statusList?: WorkCustomStatus[];
  taskStatusOverrides?: Record<string, string>;
  onChangeTaskStatus?: (taskId: string, status: WorkCustomStatus) => Promise<void>;
  onSelectTask: (taskId: string) => void;
  onPatchTask: (taskId: string, patch: Partial<LifeTask>, promptWaiting?: boolean) => Promise<void>;
  onQuickAdd: (payload: QuickAddSubmitPayload) => Promise<void>;
  onToggleSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  onOpenTaskMenu?: (task: LifeTask, position: { x: number; y: number }) => void;
  renamingTaskId?: string | null;
  onCommitRename?: (taskId: string, nextTitle: string) => Promise<void>;
  onCancelRename?: () => void;
  readOnly?: boolean;
}

type FlatTableRow =
  | { kind: 'group_header'; key: string; group: WorkTaskGroup }
  | { kind: 'task'; key: string; index: number; group: WorkTaskGroup; task: LifeTask }
  | { kind: 'subtask'; key: string; group: WorkTaskGroup; task: LifeTask; subtask: TaskSubtask; separate?: boolean }
  | { kind: 'quick_add'; key: string; group: WorkTaskGroup };

export const WorkTableView: React.FC<WorkTableViewProps> = ({
  dir = 'ltr',
  groups,
  allTasks,
  groupBy,
  viewConfig,
  onChangeViewConfig,
  showClosedSubtasks = false,
  projects,
  workstreams,
  assigneeOptions,
  availableTags,
  statusList,
  taskStatusOverrides,
  onChangeTaskStatus,
  onSelectTask,
  onPatchTask,
  onQuickAdd,
  onToggleSubtask,
  onOpenTaskMenu,
  renamingTaskId = null,
  onCommitRename,
  onCancelRename,
  readOnly = false,
}) => {
  const isMobile = useIsMobile();
  const isRtl = dir === 'rtl';
  const [mobileDisplay, setMobileDisplay] = useState<'table' | 'cards'>('table');
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => new Set());
  const [renameDraft, setRenameDraft] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const renderTitleInput = (task: LifeTask) => (
    <input
      type="text"
      dir="auto"
      autoFocus
      value={renameDraft}
      onFocus={() => {
        if (!renameDraft) setRenameDraft(task.title);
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
      className="flex-1 min-w-0 h-7 px-2 rounded-[var(--cu-radius-xs)] border border-[var(--cu-accent)] bg-[var(--cu-bg-input)] text-[12.5px] font-semibold text-[var(--cu-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--cu-accent)]/25"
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

  const handleToggleColumn = (colId: WorkColumnId) => {
    const exists = viewConfig.visibleColumns.includes(colId);
    const next = exists
      ? viewConfig.visibleColumns.filter((c) => c !== colId)
      : [...viewConfig.visibleColumns, colId];
    onChangeViewConfig({ visibleColumns: next });
  };

  const flatRows = useMemo<FlatTableRow[]>(() => {
    const rows: FlatTableRow[] = [];
    let rowIdx = 1;
    for (const group of groups) {
      if (groupBy !== 'none') {
        rows.push({ kind: 'group_header', key: `tgh:${group.key}`, group });
      }
      if (collapsedGroups.has(group.key)) continue;
      for (const task of group.tasks) {
        rows.push({ kind: 'task', key: `tt:${group.key}:${task.id}`, index: rowIdx++, group, task });
        const subs = showClosedSubtasks
          ? task.subtasks ?? []
          : (task.subtasks ?? []).filter((s) => !s.isCompleted);
        if (viewConfig.subtasksMode === 'expanded' || viewConfig.subtasksMode === 'separate') {
          for (const st of subs) {
            rows.push({
              kind: 'subtask',
              key: `ts:${group.key}:${task.id}:${st.id}`,
              group,
              task,
              subtask: st,
              separate: viewConfig.subtasksMode === 'separate',
            });
          }
        }
      }
      if (!readOnly) {
        rows.push({ kind: 'quick_add', key: `tqa:${group.key}`, group });
      }
    }
    return rows;
  }, [groups, groupBy, collapsedGroups, viewConfig.subtasksMode, showClosedSubtasks, readOnly]);

  const shouldVirtualize = flatRows.length > 150;
  const virtualizer = useVirtualizer({
    count: shouldVirtualize ? flatRows.length : 0,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 40,
    overscan: 14,
  });

  const bottomQuickAddGroupKey = groups[0]?.key ?? (groupBy === 'status' ? 'TODO' : '__all__');

  // Mobile optional compact cards mode
  if (isMobile && mobileDisplay === 'cards') {
    return (
      <div dir={dir} className="flex-1 overflow-y-auto bg-[var(--cu-bg-app)] p-2 space-y-2">
        <div className="flex items-center justify-end gap-1 pb-1">
          <div className="inline-flex rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] p-0.5">
            <button
              type="button"
              onClick={() => setMobileDisplay('table')}
              className="min-h-11 px-3 rounded text-xs font-semibold text-[var(--cu-text-secondary)] flex items-center gap-1 cursor-pointer"
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>{isRtl ? 'جدول' : 'Table'}</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileDisplay('cards')}
              className="min-h-11 px-3 rounded text-xs font-bold bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] flex items-center gap-1 cursor-pointer"
            >
              <LayoutList className="w-3.5 h-3.5" />
              <span>{isRtl ? 'بطاقات' : 'Cards'}</span>
            </button>
          </div>
        </div>

        {flatRows.map((row) => {
          if (row.kind === 'group_header') {
            return (
              <div
                key={row.key}
                className="pt-2 pb-1 px-1 flex items-center gap-2 text-xs font-bold text-[var(--cu-text-primary)]"
              >
                <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: row.group.color }} />
                <span dir="auto">{row.group.label}</span>
                <span className="text-[11px] font-mono tabular-nums text-[var(--cu-text-muted)]">
                  {row.group.tasks.length}
                </span>
              </div>
            );
          }
          if (row.kind !== 'task') return null;
          const task = row.task;
          const isDone = normalizeTaskStatus(task) === 'DONE';
          const relDue = formatRelativeDueDate(task.dueDate, dir, isDone);
          const prog = computeTaskAutoProgress(task);
          return (
            <div
              key={row.key}
              className="p-3 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] space-y-2"
            >
              <div className="flex items-start gap-2">
                <WorkTaskStatusSquare task={task} dir={dir} readOnly={readOnly} onPatchTask={onPatchTask} />
                <button
                  type="button"
                  dir="auto"
                  onClick={() => onSelectTask(task.id)}
                  className={cn(
                    'flex-1 text-start text-sm font-semibold pt-2 cursor-pointer',
                    isDone ? 'line-through text-[var(--cu-text-muted)]' : 'text-[var(--cu-text-primary)]'
                  )}
                >
                  {task.title}
                </button>
                <span className="text-[10.5px] font-mono tabular-nums text-[var(--cu-text-muted)] pt-3">
                  #{row.index}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 ps-2">
                <WorkTaskFieldCell
                  colId="status"
                  task={task}
                  dir={dir}
                  readOnly={readOnly}
                  projectMap={projectMap}
                  workstreamMap={workstreamMap}
                  taskMap={taskMap}
                  assigneeOptions={assigneeOptions}
                  availableTags={availableTags}
                  onPatchTask={onPatchTask}
                />
                <WorkTaskFieldCell
                  colId="priority"
                  task={task}
                  dir={dir}
                  readOnly={readOnly}
                  projectMap={projectMap}
                  workstreamMap={workstreamMap}
                  taskMap={taskMap}
                  assigneeOptions={assigneeOptions}
                  availableTags={availableTags}
                  onPatchTask={onPatchTask}
                />
                <WorkTaskFieldCell
                  colId="assignee"
                  task={task}
                  dir={dir}
                  readOnly={readOnly}
                  projectMap={projectMap}
                  workstreamMap={workstreamMap}
                  taskMap={taskMap}
                  assigneeOptions={assigneeOptions}
                  availableTags={availableTags}
                  onPatchTask={onPatchTask}
                />
                {relDue.label && (
                  <span
                    className={cn(
                      'px-2 py-0.5 rounded-md border text-[11px] font-semibold tabular-nums',
                      relDue.tone === 'overdue'
                        ? 'bg-danger-soft border-danger-border text-danger-text'
                        : 'bg-[var(--cu-bg-app)] border-[var(--cu-border)] text-[var(--cu-text-secondary)]'
                    )}
                  >
                    {relDue.label}
                  </span>
                )}
                {prog.total > 0 && (
                  <span className="text-[10.5px] font-mono tabular-nums text-[var(--cu-text-muted)]">
                    {prog.percent}%
                  </span>
                )}
              </div>
            </div>
          );
        })}

        {!readOnly && (
          <div className="rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] overflow-hidden">
            <WorkQuickAddRow
              dir={dir}
              groupKey={bottomQuickAddGroupKey}
              assigneeOptions={assigneeOptions}
              onQuickAdd={onQuickAdd}
            />
          </div>
        )}
      </div>
    );
  }

  const renderRow = (row: FlatTableRow, style?: React.CSSProperties, measureRef?: (el: Element | null) => void, dataIndex?: number) => {
    if (row.kind === 'quick_add') {
      return (
        <div key={row.key} ref={measureRef} data-index={dataIndex} style={style}>
          <WorkQuickAddRow
            dir={dir}
            groupKey={row.group.key}
            statusColor={row.group.color}
            assigneeOptions={assigneeOptions}
            availableTags={availableTags}
            compactTrigger
            onQuickAdd={onQuickAdd}
          />
        </div>
      );
    }

    if (row.kind === 'group_header') {
      const isCollapsed = collapsedGroups.has(row.group.key);
      return (
        <div
          key={row.key}
          ref={measureRef}
          data-index={dataIndex}
          style={style}
          className="flex items-center min-h-11 md:min-h-9 px-2 bg-[var(--cu-bg-app)]/80 border-b border-[var(--cu-border)]"
        >
          <button
            type="button"
            onClick={() => toggleGroup(row.group.key)}
            className="min-w-11 min-h-11 md:min-w-6 md:min-h-6 flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-pointer shrink-0"
            aria-label={
              isCollapsed
                ? isRtl ? 'توسيع المجموعة' : 'Expand group'
                : isRtl ? 'طي المجموعة' : 'Collapse group'
            }
          >
            {isCollapsed ? (
              dir === 'ltr' ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
          <span
            className="h-5 px-2 rounded-[4px] text-[10.5px] font-extrabold text-white inline-flex items-center shrink-0"
            style={{ backgroundColor: row.group.color }}
          >
            <span dir="auto">{row.group.label}</span>
          </span>
          <span className="ms-2 text-[11px] font-mono tabular-nums text-[var(--cu-text-muted)]">
            {row.group.tasks.length}
          </span>
        </div>
      );
    }

    if (row.kind === 'subtask') {
      const { task, subtask: st, separate } = row;
      return (
        <div
          key={row.key}
          ref={measureRef}
          data-index={dataIndex}
          style={style}
          className="flex items-center min-h-11 md:min-h-8 border-b border-[var(--cu-border)]/70 bg-[var(--cu-bg-app)]/45 text-xs"
        >
          <div className="sticky start-0 z-[var(--z-sticky)] w-[196px] sm:w-[280px] lg:w-[320px] shrink-0 px-2 ps-9 flex items-center gap-2 bg-[var(--cu-bg-surface)] border-e border-[var(--cu-border)] min-h-11 md:min-h-8">
            <CornerDownRight className="w-3 h-3 text-[var(--cu-text-muted)] shrink-0" />
            <button
              type="button"
              disabled={readOnly}
              onClick={() => void onToggleSubtask(task.id, st.id)}
              className="min-w-11 min-h-11 md:min-w-5 md:min-h-5 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <span
                className={cn(
                  'w-4 h-4 md:w-3.5 md:h-3.5 rounded-[3px] border flex items-center justify-center',
                  st.isCompleted
                    ? 'bg-[var(--cu-status-done)] border-[var(--cu-status-done)] text-white'
                    : 'border-[var(--cu-border-strong)]'
                )}
              >
                {st.isCompleted && <Check className="w-2.5 h-2.5 stroke-[3]" />}
              </span>
            </button>
            <span
              dir="auto"
              className={cn(
                'truncate flex-1',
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
                className="text-[10px] text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] hover:underline truncate max-w-[90px] cursor-pointer"
              >
                {task.title}
              </button>
            )}
          </div>
          <div className="flex-1 px-2 text-[10.5px] text-[var(--cu-text-muted)] truncate">
            {isRtl ? 'مهمة فرعية' : 'Subtask'}
          </div>
        </div>
      );
    }

    const { task, index } = row;
    const status = normalizeTaskStatus(task);
    const isDone = status === 'DONE';

    return (
      <div
        key={row.key}
        ref={measureRef}
        data-index={dataIndex}
        style={style}
        onContextMenu={(e) => {
          if (!onOpenTaskMenu) return;
          e.preventDefault();
          onOpenTaskMenu(task, { x: e.clientX, y: e.clientY });
        }}
        className="group flex items-stretch min-h-11 md:min-h-9 border-b border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] transition-colors"
      >
        {/* Sticky Name Column */}
        <div className="sticky start-0 z-[var(--z-sticky)] w-[196px] sm:w-[280px] lg:w-[320px] shrink-0 px-2 flex items-center gap-1.5 bg-[var(--cu-bg-surface)] group-hover:bg-[var(--cu-bg-surface-hover)] border-e border-[var(--cu-border)] min-w-0">
          <span className="w-6 text-center text-[10.5px] font-mono tabular-nums text-[var(--cu-text-muted)] shrink-0">
            {index}
          </span>
          <WorkTaskStatusSquare
            task={task}
            dir={dir}
            readOnly={readOnly}
            statusList={statusList}
            taskStatusOverrides={taskStatusOverrides}
            onChangeTaskStatus={onChangeTaskStatus}
            onPatchTask={onPatchTask}
          />
          {renamingTaskId === task.id ? (
            renderTitleInput(task)
          ) : (
            <button
              type="button"
              onClick={() => onSelectTask(task.id)}
              className={cn(
                'flex-1 min-w-0 flex items-center justify-start text-start text-[12.5px] font-semibold cursor-pointer hover:text-[var(--cu-accent)] transition-colors py-1',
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
          <button
            type="button"
            onClick={() => onSelectTask(task.id)}
            aria-label={isRtl ? 'فتح المهمة' : 'Open task'}
            className="min-w-11 min-h-11 md:min-w-6 md:min-h-6 rounded md:opacity-0 md:group-hover:opacity-100 flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer transition-opacity"
          >
            <Maximize2 className="w-3.5 h-3.5 md:w-3 md:h-3" />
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
              className="min-w-11 min-h-11 md:min-w-6 md:min-h-6 rounded md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer transition-opacity"
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Dynamic Data Cells */}
        {viewConfig.visibleColumns.map((colId) => (
          <div
            key={colId}
            className={cn(
              'shrink-0 px-1.5 flex items-center border-e border-[var(--cu-border)]/70 min-w-0',
              getColumnWidthClass(colId)
            )}
          >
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
            />
          </div>
        ))}

        {/* Spacer under trailing '+' button */}
        <div className="w-11 shrink-0" />
      </div>
    );
  };

  return (
    <div dir={dir} className="flex-1 min-h-0 flex flex-col bg-[var(--cu-bg-app)] p-2 sm:p-3 gap-2">
      {/* Mobile Table / Cards toggle */}
      {isMobile && (
        <div className="flex items-center justify-end shrink-0">
          <div className="inline-flex rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] p-0.5">
            <button
              type="button"
              onClick={() => setMobileDisplay('table')}
              className="min-h-11 px-3 rounded text-xs font-bold bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] flex items-center gap-1 cursor-pointer"
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>{isRtl ? 'جدول' : 'Table'}</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileDisplay('cards')}
              className="min-h-11 px-3 rounded text-xs font-semibold text-[var(--cu-text-secondary)] flex items-center gap-1 cursor-pointer"
            >
              <LayoutList className="w-3.5 h-3.5" />
              <span>{isRtl ? 'بطاقات' : 'Cards'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Spreadsheet Container — fits tasks tightly with zero blank gap before Quick Add */}
      <div className="max-h-full flex flex-col rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] overflow-hidden">
        <div ref={scrollRef} className="overflow-auto">
          <div className="min-w-max">
            {/* Sticky Header Row */}
            <div className="sticky top-0 z-[var(--z-sticky)] flex items-center min-h-11 md:min-h-9 border-b border-[var(--cu-border-strong)] bg-[var(--cu-bg-app)] text-[10.5px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
              <div className="sticky start-0 z-[calc(var(--z-sticky)+1)] w-[196px] sm:w-[280px] lg:w-[320px] shrink-0 px-2 flex items-center gap-2 bg-[var(--cu-bg-app)] border-e border-[var(--cu-border)] min-h-11 md:min-h-9">
                <span className="w-6 text-center font-mono">#</span>
                <span>{isRtl ? 'الاسم' : 'Name'}</span>
              </div>

              {viewConfig.visibleColumns.map((colId) => {
                const meta = WORK_COLUMN_MAP[colId];
                return (
                  <div
                    key={colId}
                    className={cn(
                      'shrink-0 px-2 border-e border-[var(--cu-border)]/70 truncate min-h-11 md:min-h-9 flex items-center',
                      getColumnWidthClass(colId)
                    )}
                  >
                    {isRtl ? meta.labelAr : meta.labelEn}
                  </div>
                );
              })}

              {/* Trailing '+' Show/Hide Columns button */}
              <div className="w-11 shrink-0 flex items-center justify-center">
                <WorkColumnsPopover
                  dir={dir}
                  visibleColumns={viewConfig.visibleColumns}
                  onToggleColumn={handleToggleColumn}
                  trigger={
                    <button
                      type="button"
                      aria-label={isRtl ? 'إظهار / إخفاء الأعمدة' : 'Show / Hide Columns'}
                      title={isRtl ? 'إظهار / إخفاء الأعمدة' : 'Show / Hide Columns'}
                      className="min-w-11 min-h-11 md:min-w-7 md:min-h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] hover:bg-[var(--cu-accent-soft)] cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  }
                />
              </div>
            </div>

            {/* Body Rows */}
            {flatRows.length === 0 ? (
              <div className="py-6 px-4 text-center text-xs text-[var(--cu-text-muted)]">
                {isRtl ? 'لا توجد مهام مطابقة للفلاتر الحالية.' : 'No tasks match the current filters.'}
              </div>
            ) : shouldVirtualize ? (
              <div className="relative" style={{ height: `${virtualizer.getTotalSize()}px` }}>
                {virtualizer.getVirtualItems().map((vItem) => {
                  const row = flatRows[vItem.index];
                  return renderRow(
                    row,
                    {
                      position: 'absolute',
                      top: 0,
                      insetInlineStart: 0,
                      width: '100%',
                      transform: `translateY(${vItem.start}px)`,
                    },
                    virtualizer.measureElement,
                    vItem.index
                  );
                })}
              </div>
            ) : (
              flatRows.map((row) => renderRow(row))
            )}
          </div>
        </div>
        {!readOnly && groups.length === 0 && (
          <div className="shrink-0 border-t border-[var(--cu-border)]">
            <WorkQuickAddRow
              dir={dir}
              groupKey={bottomQuickAddGroupKey}
              assigneeOptions={assigneeOptions}
              availableTags={availableTags}
              compactTrigger
              onQuickAdd={onQuickAdd}
              className="border-b-0"
            />
          </div>
        )}
      </div>
    </div>
  );
};
