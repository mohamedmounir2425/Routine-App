import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CornerDownRight,
  GripVertical,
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
import {
  WORK_COLUMN_MAP,
  clampWorkColumnWidth,
  getDefaultColumnWidthPx,
  type WorkColumnId,
  type WorkResizableColumnKey,
  type WorkViewConfig,
} from './workViewPrefs';
import {
  getContrastInkClass,
  inferStatusCategory,
  type WorkCustomStatus,
} from './workStatusConfig';
import { WorkStatusIcon } from './WorkStatusIcon';
import { WorkMobileTaskCard } from './WorkMobileTaskCard';
import {
  buildProjectMap,
  buildWorkstreamMap,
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
  onAddSubtask?: (taskId: string, title: string) => Promise<void>;
  onToggleSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  onOpenTaskMenu?: (task: LifeTask, position: { x: number; y: number }) => void;
  onCreateExternalAssignee?: (name: string) => WorkAssigneeOption;
  onRemoveExternalAssignee?: (id: string) => void;
  selectedTaskIds?: Set<string>;
  onToggleSelectTask?: (taskId: string) => void;
  onToggleSelectAll?: (taskIds: string[]) => void;
  onReorderTasks?: (groupKey: string, orderedTaskIds: string[]) => Promise<void>;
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

const ColumnResizeHandle: React.FC<{
  label: string;
  isResizing?: boolean;
  onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => void;
  onDoubleClick: () => void;
}> = ({ label, isResizing = false, onPointerDown, onDoubleClick }) => (
  <div
    role="separator"
    aria-orientation="vertical"
    aria-label={label}
    title={label}
    onPointerDown={onPointerDown}
    onDoubleClick={(e) => {
      e.stopPropagation();
      onDoubleClick();
    }}
    onClick={(e) => e.stopPropagation()}
    className="hidden md:flex absolute top-0 bottom-0 -end-1 w-2.5 z-20 cursor-col-resize justify-center group/resize touch-none"
  >
    <span
      className={cn(
        'w-[2px] h-full transition-opacity rounded-full',
        isResizing
          ? 'bg-[var(--cu-accent)] opacity-100'
          : 'bg-[var(--cu-accent)]/70 opacity-0 group-hover/resize:opacity-100'
      )}
    />
  </div>
);

const SortableColumnHeader: React.FC<{
  colId: WorkColumnId;
  label: string;
  disabled?: boolean;
  widthStyle?: React.CSSProperties;
  isResizing?: boolean;
  isRtl?: boolean;
  onResizePointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onResizeDoubleClick?: () => void;
}> = ({
  colId,
  label,
  disabled = false,
  widthStyle,
  isResizing = false,
  isRtl = false,
  onResizePointerDown,
  onResizeDoubleClick,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `col:${colId}`,
    disabled,
  });
  return (
    <div
      ref={setNodeRef}
      style={{
        ...widthStyle,
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      {...attributes}
      {...listeners}
      className={cn(
        'relative shrink-0 px-2 border-e border-[var(--cu-border)]/70 truncate min-h-11 md:min-h-9 flex items-center gap-1 select-none',
        !widthStyle && getColumnWidthClass(colId),
        !disabled && 'cursor-grab active:cursor-grabbing hover:bg-black/[0.03] dark:hover:bg-white/[0.04]',
        isDragging && 'opacity-70 bg-[var(--cu-bg-elevated)] shadow-md z-[var(--z-popover)] rounded-sm'
      )}
    >
      <span className="truncate">{label}</span>
      {!disabled && onResizePointerDown && onResizeDoubleClick && (
        <ColumnResizeHandle
          label={isRtl ? 'اسحب لتغيير عرض العمود (نقر مزدوج لإعادة الضبط)' : 'Drag to resize column (double-click to reset)'}
          isResizing={isResizing}
          onPointerDown={onResizePointerDown}
          onDoubleClick={onResizeDoubleClick}
        />
      )}
    </div>
  );
};

interface SortableTaskRowShellProps {
  id: string;
  disabled: boolean;
  style?: React.CSSProperties;
  measureRef?: (el: HTMLDivElement | null) => void;
  dataIndex?: number;
  selected?: boolean;
  onContextMenu?: React.MouseEventHandler<HTMLDivElement>;
  children: (dragHandleProps: {
    attributes: ReturnType<typeof useSortable>['attributes'];
    listeners: ReturnType<typeof useSortable>['listeners'];
    isDragging: boolean;
  }) => React.ReactNode;
}

const SortableTaskRowShell: React.FC<SortableTaskRowShellProps> = ({
  id,
  disabled,
  style,
  measureRef,
  dataIndex,
  selected = false,
  onContextMenu,
  children,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled,
  });

  const mergedRef = (el: HTMLDivElement | null) => {
    setNodeRef(el);
    measureRef?.(el);
  };

  return (
    <div
      ref={mergedRef}
      data-index={dataIndex}
      onContextMenu={onContextMenu}
      style={{
        ...style,
        transform: transform
          ? `${style?.transform ? `${style.transform} ` : ''}${CSS.Transform.toString(transform)}`
          : style?.transform,
        transition,
      }}
      className={cn(
        'group flex items-stretch min-h-11 md:min-h-9 border-b border-[var(--cu-border)] transition-colors',
        selected
          ? 'bg-[var(--cu-accent-soft)]/60 hover:bg-[var(--cu-accent-soft)]/80'
          : 'bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)]',
        isDragging && 'opacity-80 shadow-lg z-[var(--z-overlay)]'
      )}
    >
      {children({ attributes, listeners, isDragging })}
    </div>
  );
};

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
  onAddSubtask,
  onToggleSubtask,
  onOpenTaskMenu,
  onCreateExternalAssignee,
  onRemoveExternalAssignee,
  selectedTaskIds,
  onToggleSelectTask,
  onToggleSelectAll,
  onReorderTasks,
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
  const [resizingCol, setResizingCol] = useState<{
    key: WorkResizableColumnKey;
    width: number;
  } | null>(null);
  const resizeStateRef = useRef<{
    key: WorkResizableColumnKey;
    pointerId: number;
    startX: number;
    startWidth: number;
    currentWidth: number;
  } | null>(null);
  const viewConfigRef = useRef(viewConfig);
  viewConfigRef.current = viewConfig;
  const onChangeViewConfigRef = useRef(onChangeViewConfig);
  onChangeViewConfigRef.current = onChangeViewConfig;
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const isResizingActive = Boolean(resizingCol);
  useEffect(() => {
    if (!isResizingActive) return;
    const prevCursor = document.body.style.cursor;
    const prevSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onPointerMove = (e: PointerEvent) => {
      const state = resizeStateRef.current;
      if (!state || e.pointerId !== state.pointerId) return;
      const rawDelta = isRtl ? state.startX - e.clientX : e.clientX - state.startX;
      const nextWidth = clampWorkColumnWidth(state.key, state.startWidth + rawDelta);
      state.currentWidth = nextWidth;
      setResizingCol({ key: state.key, width: nextWidth });
    };

    const finishResize = (e: PointerEvent) => {
      const state = resizeStateRef.current;
      if (!state || e.pointerId !== state.pointerId) return;
      const nextWidths = {
        ...(viewConfigRef.current.columnWidths ?? {}),
        [state.key]: state.currentWidth,
      };
      resizeStateRef.current = null;
      setResizingCol(null);
      onChangeViewConfigRef.current({ columnWidths: nextWidths });
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', finishResize);
    window.addEventListener('pointercancel', finishResize);
    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevSelect;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', finishResize);
      window.removeEventListener('pointercancel', finishResize);
    };
  }, [isResizingActive, isRtl]);

  const startColumnResize = (
    key: WorkResizableColumnKey,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (isMobile || e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const measured = e.currentTarget.parentElement?.offsetWidth;
    const startWidth =
      measured && measured > 40
        ? measured
        : viewConfig.columnWidths?.[key] ?? getDefaultColumnWidthPx(key);
    resizeStateRef.current = {
      key,
      pointerId: e.pointerId,
      startX: e.clientX,
      startWidth,
      currentWidth: clampWorkColumnWidth(key, startWidth),
    };
    setResizingCol({ key, width: clampWorkColumnWidth(key, startWidth) });
  };

  const resetColumnWidth = (key: WorkResizableColumnKey) => {
    const existing = viewConfig.columnWidths;
    if (!existing || !(key in existing)) return;
    const next = { ...existing };
    delete next[key];
    onChangeViewConfig({ columnWidths: Object.keys(next).length > 0 ? next : undefined });
  };

  const getColumnWidthStyle = (key: WorkResizableColumnKey): React.CSSProperties | undefined => {
    const width =
      resizingCol?.key === key ? resizingCol.width : viewConfig.columnWidths?.[key];
    if (typeof width !== 'number' || !Number.isFinite(width)) return undefined;
    return { width, minWidth: width, maxWidth: width };
  };

  const nameWidthStyle = getColumnWidthStyle('name');

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const renderTitleInput = (task: LifeTask) => (
    <input
      type="text"
      dir={renameDraft ? 'auto' : dir}
      autoFocus
      value={renameDraft}
      onFocus={(e) => {
        if (!renameDraft) setRenameDraft(task.title);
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

  const visibleTaskIds = useMemo(
    () => flatRows.filter((r): r is Extract<FlatTableRow, { kind: 'task' }> => r.kind === 'task').map((r) => r.task.id),
    [flatRows]
  );

  const selectedCount = selectedTaskIds?.size ?? 0;
  const allVisibleSelected =
    visibleTaskIds.length > 0 && visibleTaskIds.every((id) => selectedTaskIds?.has(id));
  const someVisibleSelected =
    !allVisibleSelected && visibleTaskIds.some((id) => selectedTaskIds?.has(id));

  const shouldVirtualize = flatRows.length > 150;
  const virtualizer = useVirtualizer({
    count: shouldVirtualize ? flatRows.length : 0,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 40,
    overscan: 14,
  });

  const handleColumnDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const activeId = String(active.id);
    const overId = String(over.id);
    if (!activeId.startsWith('col:') || !overId.startsWith('col:')) return;
    const fromCol = activeId.slice(4) as WorkColumnId;
    const toCol = overId.slice(4) as WorkColumnId;
    const oldIdx = viewConfig.visibleColumns.indexOf(fromCol);
    const newIdx = viewConfig.visibleColumns.indexOf(toCol);
    if (oldIdx === -1 || newIdx === -1) return;
    onChangeViewConfig({ visibleColumns: arrayMove(viewConfig.visibleColumns, oldIdx, newIdx) });
  };

  const handleRowDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id || !onReorderTasks) return;
    const activeStr = String(active.id);
    const overStr = String(over.id);
    if (!activeStr.startsWith('row:') || !overStr.startsWith('row:')) return;

    const activeRow = flatRows.find(
      (r): r is Extract<FlatTableRow, { kind: 'task' }> => r.kind === 'task' && `row:${r.group.key}:${r.task.id}` === activeStr
    );
    const overRow = flatRows.find(
      (r): r is Extract<FlatTableRow, { kind: 'task' }> => r.kind === 'task' && `row:${r.group.key}:${r.task.id}` === overStr
    );
    if (!activeRow || !overRow || activeRow.group.key !== overRow.group.key) return;

    const groupTaskIds = activeRow.group.tasks.map((t) => t.id);
    const oldIdx = groupTaskIds.indexOf(activeRow.task.id);
    const newIdx = groupTaskIds.indexOf(overRow.task.id);
    if (oldIdx === -1 || newIdx === -1) return;
    void onReorderTasks(activeRow.group.key, arrayMove(groupTaskIds, oldIdx, newIdx));
  };

  const sortableRowIds = useMemo(
    () =>
      flatRows
        .filter((r): r is Extract<FlatTableRow, { kind: 'task' }> => r.kind === 'task')
        .map((r) => `row:${r.group.key}:${r.task.id}`),
    [flatRows]
  );

  const sortableColIds = useMemo(
    () => viewConfig.visibleColumns.map((c) => `col:${c}`),
    [viewConfig.visibleColumns]
  );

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
          return (
            <WorkMobileTaskCard
              key={row.key}
              task={task}
              dir={dir}
              readOnly={readOnly}
              rowIndex={row.index}
              assigneeOptions={assigneeOptions}
              availableTags={availableTags}
              statusList={statusList}
              taskStatusOverrides={taskStatusOverrides}
              onChangeTaskStatus={onChangeTaskStatus}
              onSelectTask={onSelectTask}
              onPatchTask={onPatchTask}
              onOpenTaskMenu={onOpenTaskMenu}
            />
          );
        })}
      </div>
    );
  }

  const renderRow = (
    row: FlatTableRow,
    style?: React.CSSProperties,
    measureRef?: (el: HTMLDivElement | null) => void,
    dataIndex?: number
  ) => {
    if (row.kind === 'group_header') {
      const isCollapsed = collapsedGroups.has(row.group.key);
      return (
        <div
          key={row.key}
          ref={measureRef}
          data-index={dataIndex}
          style={style}
          className="h-9 px-2.5 flex items-center bg-[var(--cu-bg-app)] border-b border-[var(--cu-border)]"
        >
          <div className="sticky start-0 z-[var(--z-sticky)] w-fit flex items-center gap-2 bg-[var(--cu-bg-app)] pe-3">
          <button
            type="button"
            onClick={() => toggleGroup(row.group.key)}
            className="flex items-center gap-1.5 text-xs font-bold cursor-pointer text-[var(--cu-text-primary)]"
          >
            {isCollapsed ? (
              dir === 'ltr' ? <ChevronRight className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" /> : <ChevronLeft className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" />
            )}
            <span
              className={cn(
                'h-5 px-2 rounded-[4px] text-[10.5px] font-bold inline-flex items-center gap-1.5',
                getContrastInkClass(row.group.color)
              )}
              style={{ backgroundColor: row.group.color }}
            >
              {groupBy === 'status' && (
                <WorkStatusIcon
                  category={row.group.statusCategory ?? inferStatusCategory(row.group.key)}
                  onSolid
                  size="xs"
                />
              )}
              <span dir="auto">{row.group.label}</span>
            </span>
          </button>
          <span className="text-[11px] font-mono tabular-nums text-[var(--cu-text-muted)]">
            {row.group.tasks.length}
          </span>
          </div>
        </div>
      );
    }

    if (row.kind === 'quick_add') {
      return (
        <div
          key={row.key}
          ref={measureRef}
          data-index={dataIndex}
          style={style}
          className="border-b border-[var(--cu-border)] bg-[var(--cu-bg-surface)]"
        >
          <div className="sticky start-0 z-[var(--z-sticky)] w-[100cqi] max-w-[100cqi]">
            <WorkQuickAddRow
              dir={dir}
              groupKey={row.group.key}
              assigneeOptions={assigneeOptions}
              availableTags={availableTags}
              compactTrigger
              onQuickAdd={onQuickAdd}
              className="border-b-0"
            />
          </div>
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
          className="h-8 flex items-center border-b border-[var(--cu-border)] bg-[var(--cu-bg-surface)]/50 hover:bg-[var(--cu-bg-surface-hover)] text-xs"
        >
          <div
            style={nameWidthStyle}
            className={cn(
              'sticky start-0 z-[var(--z-sticky)] shrink-0 ps-8 pe-2 flex items-center gap-2 bg-[var(--cu-bg-surface)]/80 backdrop-blur-[6px] border-e border-[var(--cu-border)] h-full min-w-0',
              !nameWidthStyle && 'w-[224px] sm:w-[280px] lg:w-[320px]'
            )}
          >
            <CornerDownRight className="w-3 h-3 text-[var(--cu-text-muted)] shrink-0" />
            <button
              type="button"
              disabled={readOnly}
              onClick={() => void onToggleSubtask(task.id, st.id)}
              className={cn(
                'w-3.5 h-3.5 rounded-[3px] border flex items-center justify-center shrink-0 cursor-pointer transition-colors',
                st.isCompleted
                  ? 'bg-[var(--cu-status-done)] border-[var(--cu-status-done)] text-white'
                  : 'border-[var(--cu-border-strong)] hover:border-[var(--cu-accent)]'
              )}
              aria-label={st.isCompleted ? 'Undo subtask' : 'Complete subtask'}
            >
              {st.isCompleted && <Check className="w-2.5 h-2.5" strokeWidth={2.5} />}
            </button>
            <span
              dir="auto"
              className={cn(
                'truncate flex-1',
                st.isCompleted
                  ? 'line-through text-[var(--cu-text-muted)]'
                  : 'text-[var(--cu-text-primary)]'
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

    const { task, index, group } = row;
    const status = normalizeTaskStatus(task);
    const isDone = status === 'DONE';
    const isSelected = Boolean(selectedTaskIds?.has(task.id));
    const canDragRow = !readOnly && !isMobile && !shouldVirtualize && Boolean(onReorderTasks);

    return (
      <SortableTaskRowShell
        key={row.key}
        id={`row:${group.key}:${task.id}`}
        disabled={!canDragRow}
        style={style}
        measureRef={measureRef}
        dataIndex={dataIndex}
        selected={isSelected}
        onContextMenu={(e) => {
          if (!onOpenTaskMenu) return;
          e.preventDefault();
          onOpenTaskMenu(task, { x: e.clientX, y: e.clientY });
        }}
      >
        {({ attributes, listeners }) => (
          <>
            {/* Sticky Name Column */}
            <div
              style={nameWidthStyle}
              className={cn(
                'sticky start-0 z-[var(--z-sticky)] shrink-0 px-2 flex items-center gap-1.5 backdrop-blur-[6px] shadow-[0_0_10px_-4px_rgba(15,23,42,0.16)] dark:shadow-[0_0_12px_-4px_rgba(0,0,0,0.42)] border-e border-[var(--cu-border)] min-w-0',
                !nameWidthStyle && 'w-[224px] sm:w-[280px] lg:w-[320px]',
                isSelected
                  ? 'bg-[var(--cu-accent-soft)]/80'
                  : 'bg-[var(--cu-bg-surface)]/82 group-hover:bg-[var(--cu-bg-surface-hover)]/88'
              )}
            >
              {/* Subtle row drag handle (desktop) */}
              {canDragRow && (
                <button
                  type="button"
                  {...attributes}
                  {...listeners}
                  aria-label={isRtl ? 'إعادة ترتيب الصف' : 'Reorder row'}
                  className="hidden md:flex w-3.5 h-6 -ms-1 items-center justify-center text-[var(--cu-text-muted)] opacity-0 group-hover:opacity-70 hover:!opacity-100 cursor-grab active:cursor-grabbing shrink-0"
                >
                  <GripVertical className="w-3 h-3" />
                </button>
              )}

              {/* Row Number <-> Hover/Selected Checkbox (ClickUp style) */}
              {onToggleSelectTask ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleSelectTask(task.id);
                  }}
                  aria-label={isSelected ? (isRtl ? 'إلغاء تحديد المهمة' : 'Deselect task') : (isRtl ? 'تحديد المهمة' : 'Select task')}
                  aria-pressed={isSelected}
                  className="relative w-6 h-6 md:w-5 md:h-5 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <span
                    className={cn(
                      'text-[10px] md:text-[10.5px] font-mono tabular-nums text-[var(--cu-text-muted)] transition-opacity',
                      isSelected || selectedCount > 0 ? 'opacity-0' : 'opacity-100 md:group-hover:opacity-0'
                    )}
                  >
                    {index}
                  </span>
                  <span
                    className={cn(
                      'absolute inset-0 m-auto w-4 h-4 rounded-[4px] border flex items-center justify-center transition-all',
                      isSelected
                        ? 'opacity-100 bg-[var(--cu-accent)] border-[var(--cu-accent)] text-white'
                        : selectedCount > 0
                        ? 'opacity-100 border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)]'
                        : 'opacity-0 md:group-hover:opacity-100 border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] hover:border-[var(--cu-accent)]'
                    )}
                  >
                    {isSelected && <Check className="w-3 h-3" strokeWidth={2.5} />}
                  </span>
                </button>
              ) : (
                <span className="w-4 md:w-6 text-center text-[10px] md:text-[10.5px] font-mono tabular-nums text-[var(--cu-text-muted)] shrink-0">
                  {index}
                </span>
              )}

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
                className="hidden md:flex md:w-6 md:h-6 rounded md:opacity-0 md:group-hover:opacity-100 items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer transition-opacity"
              >
                <Maximize2 className="w-3 h-3" />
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
                  className="w-7 h-7 md:w-6 md:h-6 rounded md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer transition-opacity"
                >
                  <MoreHorizontal className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Dynamic Data Cells */}
            {viewConfig.visibleColumns.map((colId) => {
              const colWidthStyle = getColumnWidthStyle(colId);
              return (
                <div
                  key={colId}
                  style={colWidthStyle}
                  className={cn(
                    'shrink-0 px-1.5 flex items-center border-e border-[var(--cu-border)]/70 min-w-0',
                    !colWidthStyle && getColumnWidthClass(colId)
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
                    onSelectTask={onSelectTask}
                    onToggleSubtask={onToggleSubtask}
                    onAddSubtask={onAddSubtask}
                    onCreateExternalAssignee={onCreateExternalAssignee}
                    onRemoveExternalAssignee={onRemoveExternalAssignee}
                  />
                </div>
              );
            })}

            {/* Spacer under trailing '+' button */}
            <div className="w-11 shrink-0" />
          </>
        )}
      </SortableTaskRowShell>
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

      {/* Spreadsheet Container */}
      <div className="max-h-full flex flex-col rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] overflow-hidden [container-type:inline-size]">
        <div ref={scrollRef} className="overflow-auto">
          <div className="min-w-max">
            {/* Sticky Header Row (draggable columns) */}
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleColumnDragEnd}
            >
              <div className="sticky top-0 z-[calc(var(--z-sticky)+2)] flex items-center min-h-11 md:min-h-9 border-b border-[var(--cu-border-strong)] bg-[var(--cu-bg-app)] text-[10.5px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
                <div
                  style={nameWidthStyle}
                  className={cn(
                    'relative sticky start-0 z-[calc(var(--z-sticky)+1)] shrink-0 px-2 flex items-center gap-1.5 bg-[var(--cu-bg-app)]/84 backdrop-blur-[6px] shadow-[0_0_10px_-4px_rgba(15,23,42,0.18)] dark:shadow-[0_0_12px_-4px_rgba(0,0,0,0.45)] border-e border-[var(--cu-border)] min-h-11 md:min-h-9',
                    !nameWidthStyle && 'w-[224px] sm:w-[280px] lg:w-[320px]'
                  )}
                >
                  {!readOnly && !isMobile && !shouldVirtualize && Boolean(onReorderTasks) && (
                    <span aria-hidden="true" className="hidden md:block w-3.5 -ms-1 shrink-0" />
                  )}
                  {onToggleSelectAll ? (
                    <button
                      type="button"
                      onClick={() => onToggleSelectAll(visibleTaskIds)}
                      aria-label={isRtl ? 'تحديد الكل' : 'Select all tasks'}
                      className="w-6 h-6 md:w-5 md:h-5 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <span
                        className={cn(
                          'w-4 h-4 rounded-[4px] border flex items-center justify-center transition-colors',
                          allVisibleSelected
                            ? 'bg-[var(--cu-accent)] border-[var(--cu-accent)] text-white'
                            : someVisibleSelected
                            ? 'bg-[var(--cu-accent-soft)] border-[var(--cu-accent)] text-[var(--cu-accent)]'
                            : 'border-[var(--cu-border-strong)] hover:border-[var(--cu-accent)]'
                        )}
                      >
                        {allVisibleSelected ? (
                          <Check className="w-3 h-3" strokeWidth={2.5} />
                        ) : someVisibleSelected ? (
                          <span className="w-2 h-0.5 bg-[var(--cu-accent)] rounded-full block" />
                        ) : null}
                      </span>
                    </button>
                  ) : (
                    <span className="w-6 text-center font-mono">#</span>
                  )}
                  <span>{isRtl ? 'الاسم' : 'Name'}</span>
                  {!isMobile && (
                    <ColumnResizeHandle
                      label={isRtl ? 'اسحب لتغيير عرض عمود الاسم (نقر مزدوج لإعادة الضبط)' : 'Drag to resize Name column (double-click to reset)'}
                      isResizing={resizingCol?.key === 'name'}
                      onPointerDown={(e) => startColumnResize('name', e)}
                      onDoubleClick={() => resetColumnWidth('name')}
                    />
                  )}
                </div>

                <SortableContext items={sortableColIds} strategy={horizontalListSortingStrategy}>
                  {viewConfig.visibleColumns.map((colId) => {
                    const meta = WORK_COLUMN_MAP[colId];
                    return (
                      <SortableColumnHeader
                        key={colId}
                        colId={colId}
                        label={isRtl ? meta.labelAr : meta.labelEn}
                        disabled={isMobile}
                        widthStyle={getColumnWidthStyle(colId)}
                        isResizing={resizingCol?.key === colId}
                        isRtl={isRtl}
                        onResizePointerDown={(e) => startColumnResize(colId, e)}
                        onResizeDoubleClick={() => resetColumnWidth(colId)}
                      />
                    );
                  })}
                </SortableContext>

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
            </DndContext>

            {/* Body Rows (draggable within group on desktop) */}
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
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleRowDragEnd}
              >
                <SortableContext items={sortableRowIds} strategy={verticalListSortingStrategy}>
                  {flatRows.map((row) => renderRow(row))}
                </SortableContext>
              </DndContext>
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
