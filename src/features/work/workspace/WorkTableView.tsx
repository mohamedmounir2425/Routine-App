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
  ArrowDown,
  ArrowUp,
  Calculator,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  CornerDownRight,
  Download,
  GripVertical,
  LayoutList,
  Maximize2,
  MoreHorizontal,
  Pencil,
  Plus,
  Sun,
  Table2,
  X,
} from 'lucide-react';
import { appFeedback } from '../../../shared/ui/appFeedback';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { cn } from '../../../lib/utils';
import type {
  LifeProject,
  LifeTask,
  TaskSubtask,
  WorkCustomFieldDef,
  WorkCustomFieldValue,
  WorkFormulaFormat,
  Workstream,
} from '../../../types';
import { normalizeTaskStatus } from '../focus/focusEngine';
import { WorkCustomFieldCell } from './WorkCustomFieldCell';
import {
  SUMMARY_OP_OPTIONS,
  computeCellSelectionStats,
  computeNumericSummary,
  describeFormulaExpression,
  evaluateCustomFieldNumericValue,
  formatMoneyValue,
  formatNumberValue,
  formatPercentValue,
  formatSummaryResult,
  getCustomFieldCurrency,
  getCustomFieldNumericKind,
  getDefaultSummaryOpForField,
  type ScopedCustomFieldDef,
  type WorkColumnSummaryOp,
  type WorkNumericKind,
} from './workCustomFields';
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
  type WorkSortColumnKey,
  type WorkViewConfig,
} from './workViewPrefs';
import {
  buildFillPatches,
  isFillableColumn,
  type WorkBatchTaskUpdate,
} from './workTableFillHandle';
import { downloadWorkTableXlsx } from './workTableExport';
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
  sortTasksByColumn,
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
  onBatchPatchTasks?: (updates: WorkBatchTaskUpdate[], labelEn: string, labelAr: string) => Promise<void>;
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
  dailyPlanTaskIds?: Set<string>;
  onToggleDailyPlan?: (taskId: string) => void;
  readOnly?: boolean;
  customFields?: ScopedCustomFieldDef[];
  canManageCustomFields?: boolean;
  scopeTitle?: string;
  onAddCustomField?: () => void;
  onEditCustomField?: (field: ScopedCustomFieldDef) => void;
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
  sortDir?: 'asc' | 'desc' | null;
  onToggleSort?: () => void;
  onResizePointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onResizeDoubleClick?: () => void;
}> = ({
  colId,
  label,
  disabled = false,
  widthStyle,
  isResizing = false,
  isRtl = false,
  sortDir = null,
  onToggleSort,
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
      onClick={() => onToggleSort?.()}
      className={cn(
        'relative shrink-0 px-2 border-e border-[var(--cu-border)]/70 truncate min-h-11 md:min-h-9 flex items-center justify-between gap-1 select-none',
        !widthStyle && getColumnWidthClass(colId),
        !disabled
          ? 'cursor-grab active:cursor-grabbing hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
          : 'cursor-pointer hover:bg-black/[0.03] dark:hover:bg-white/[0.04]',
        sortDir && 'text-[var(--cu-accent)]',
        isDragging && 'opacity-70 bg-[var(--cu-bg-elevated)] shadow-md z-[var(--z-popover)] rounded-sm'
      )}
    >
      <span className="truncate">{label}</span>
      {sortDir === 'asc' && <ArrowUp className="w-3 h-3 shrink-0" />}
      {sortDir === 'desc' && <ArrowDown className="w-3 h-3 shrink-0" />}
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

export const WorkTableView: React.FC<WorkTableViewProps> = React.memo(({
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
  onBatchPatchTasks,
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
  dailyPlanTaskIds,
  onToggleDailyPlan,
  readOnly = false,
  customFields = [],
  canManageCustomFields = false,
  scopeTitle,
  onAddCustomField,
  onEditCustomField,
}) => {
  const isMobile = useIsMobile();
  const isRtl = dir === 'rtl';
  const [mobileDisplay, setMobileDisplay] = useState<'table' | 'cards'>('table');
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => new Set());
  const [renameDraft, setRenameDraft] = useState('');
  const [calculateMode, setCalculateMode] = useState(false);
  const [selectedCalcCells, setSelectedCalcCells] = useState<
    Record<string, { value: number; kind: WorkNumericKind; currency?: string }>
  >({});
  const dragCalcRef = useRef<{ active: boolean; mode: 'add' | 'remove'; colKey: string } | null>(null);
  const lastCalcAnchorRef = useRef<{ colKey: string; taskId: string } | null>(null);
  const [fillDrag, setFillDrag] = useState<{
    colKey: string;
    sourceTaskId: string;
    sourceIdx: number;
    currentIdx: number;
    altKey: boolean;
  } | null>(null);
  const fillDragRef = useRef(fillDrag);
  fillDragRef.current = fillDrag;

  const visibleCustomFields = useMemo(
    () =>
      customFields.filter(
        (cf) => !(viewConfig.hiddenCustomFieldIds ?? []).includes(cf.id)
      ),
    [customFields, viewConfig.hiddenCustomFieldIds]
  );

  const selectedCalcEntries = Object.values(selectedCalcCells);
  const calcStats = useMemo(
    () => computeCellSelectionStats(selectedCalcEntries.map((c) => c.value)),
    [selectedCalcEntries]
  );
  const calcDisplayMeta = useMemo<{ kind: WorkNumericKind; currency: string }>(() => {
    if (selectedCalcEntries.length === 0) return { kind: 'number', currency: 'ج.م' };
    const first = selectedCalcEntries[0];
    const sameKind = selectedCalcEntries.every((c) => c.kind === first.kind);
    if (!sameKind) return { kind: 'number', currency: 'ج.م' };
    if (first.kind === 'money') {
      const sameCurr = selectedCalcEntries.every((c) => (c.currency || 'ج.م') === (first.currency || 'ج.م'));
      return { kind: sameCurr ? 'money' : 'number', currency: first.currency || 'ج.م' };
    }
    return { kind: first.kind, currency: 'ج.م' };
  }, [selectedCalcEntries]);

  useEffect(() => {
    const endDrag = () => {
      dragCalcRef.current = null;
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    return () => {
      window.removeEventListener('pointerup', endDrag);
      window.removeEventListener('pointercancel', endDrag);
    };
  }, []);

  useEffect(() => {
    if (selectedCalcEntries.length === 0 && !calculateMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedCalcCells({});
        setCalculateMode(false);
        dragCalcRef.current = null;
        lastCalcAnchorRef.current = null;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedCalcEntries.length, calculateMode]);

  const handleToggleCustomFieldVisibility = (fieldId: string) => {
    const curr = viewConfig.hiddenCustomFieldIds ?? [];
    const next = curr.includes(fieldId) ? curr.filter((id) => id !== fieldId) : [...curr, fieldId];
    onChangeViewConfig({ hiddenCustomFieldIds: next });
  };

  const getColumnSummaryOp = (
    colKey: string,
    fieldType?: WorkCustomFieldDef['type'],
    formulaFormat?: WorkFormulaFormat
  ): WorkColumnSummaryOp => {
    const saved = viewConfig.columnSummaries?.[colKey];
    if (saved) return saved;
    return getDefaultSummaryOpForField(colKey, fieldType, formulaFormat);
  };

  const setColumnSummaryOp = (colKey: string, op: WorkColumnSummaryOp) => {
    onChangeViewConfig({
      columnSummaries: {
        ...(viewConfig.columnSummaries ?? {}),
        [colKey]: op,
      },
    });
  };

  const handleUpdateCustomFieldValue = (
    task: LifeTask,
    fieldId: string,
    nextVal: WorkCustomFieldValue
  ) => {
    const prev = task.customFieldValues ?? {};
    const next: Record<string, WorkCustomFieldValue> = { ...prev };
    if (nextVal === null || nextVal === '') delete next[fieldId];
    else next[fieldId] = nextVal;
    void onPatchTask(task.id, {
      customFieldValues: Object.keys(next).length > 0 ? next : undefined,
    });
  };

  const allShownTasks = useMemo(
    () => groups.flatMap((g) => g.tasks),
    [groups]
  );

  const getTaskNumericCell = (
    task: LifeTask,
    colKey: string
  ): { value: number; kind: WorkNumericKind; currency?: string } | null => {
    if (colKey === 'estimate') {
      return typeof task.estimatedMinutes === 'number' && Number.isFinite(task.estimatedMinutes)
        ? { value: task.estimatedMinutes, kind: 'minutes' }
        : null;
    }
    if (colKey === 'tracked') {
      return typeof task.actualMinutes === 'number' && Number.isFinite(task.actualMinutes)
        ? { value: task.actualMinutes, kind: 'minutes' }
        : null;
    }
    if (colKey.startsWith('cf:')) {
      const cfId = colKey.slice(3);
      const cf = customFields.find((f) => f.id === cfId);
      if (!cf) return null;
      const kind = getCustomFieldNumericKind(cf);
      if (!kind) return null;
      const value = evaluateCustomFieldNumericValue(cf, task, customFields);
      if (value === null) return null;
      return { value, kind, currency: getCustomFieldCurrency(cf) };
    }
    return null;
  };

  const handleCalcPointerDown = (
    e: React.PointerEvent,
    taskId: string,
    colKey: string,
    value: number,
    kind: WorkNumericKind,
    currency?: string
  ) => {
    if (e.button !== 0) return;
    if (e.shiftKey && lastCalcAnchorRef.current?.colKey === colKey) {
      const anchorIdx = allShownTasks.findIndex((t) => t.id === lastCalcAnchorRef.current?.taskId);
      const targetIdx = allShownTasks.findIndex((t) => t.id === taskId);
      if (anchorIdx !== -1 && targetIdx !== -1) {
        const start = Math.min(anchorIdx, targetIdx);
        const end = Math.max(anchorIdx, targetIdx);
        setSelectedCalcCells((prev) => {
          const next = { ...prev };
          for (let i = start; i <= end; i += 1) {
            const t = allShownTasks[i];
            const cell = getTaskNumericCell(t, colKey);
            if (cell) next[`${t.id}:${colKey}`] = cell;
          }
          return next;
        });
        return;
      }
    }

    const cellKey = `${taskId}:${colKey}`;
    const willAdd = !(cellKey in selectedCalcCells);
    setSelectedCalcCells((prev) => {
      const next = { ...prev };
      if (willAdd) next[cellKey] = { value, kind, currency };
      else delete next[cellKey];
      return next;
    });
    lastCalcAnchorRef.current = { colKey, taskId };
    dragCalcRef.current = { active: true, mode: willAdd ? 'add' : 'remove', colKey };
  };

  const handleCalcPointerEnter = (
    taskId: string,
    colKey: string,
    value: number,
    kind: WorkNumericKind,
    currency?: string
  ) => {
    const drag = dragCalcRef.current;
    if (!drag?.active) return;
    const cellKey = `${taskId}:${colKey}`;
    setSelectedCalcCells((prev) => {
      const exists = cellKey in prev;
      if (drag.mode === 'add' && exists) return prev;
      if (drag.mode === 'remove' && !exists) return prev;
      const next = { ...prev };
      if (drag.mode === 'add') next[cellKey] = { value, kind, currency };
      else delete next[cellKey];
      return next;
    });
  };

  const hasAnySummaryColumn = useMemo(
    () =>
      viewConfig.visibleColumns.includes('estimate') ||
      viewConfig.visibleColumns.includes('tracked') ||
      visibleCustomFields.some(
        (cf) => cf.type === 'money' || cf.type === 'number' || cf.type === 'formula'
      ),
    [viewConfig.visibleColumns, visibleCustomFields]
  );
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

  const handleToggleSort = (colKey: WorkSortColumnKey) => {
    if (viewConfig.sortBy !== colKey) {
      onChangeViewConfig({ sortBy: colKey, sortDirection: 'asc' });
    } else if (viewConfig.sortDirection !== 'desc') {
      onChangeViewConfig({ sortBy: colKey, sortDirection: 'desc' });
    } else {
      onChangeViewConfig({ sortBy: null, sortDirection: 'asc' });
    }
  };

  const getSortDirFor = (colKey: WorkSortColumnKey): 'asc' | 'desc' | null =>
    viewConfig.sortBy === colKey ? viewConfig.sortDirection ?? 'asc' : null;

  const flatRows = useMemo<FlatTableRow[]>(() => {
    const rows: FlatTableRow[] = [];
    let rowIdx = 1;
    for (const group of groups) {
      if (groupBy !== 'none') {
        rows.push({ kind: 'group_header', key: `tgh:${group.key}`, group });
      }
      if (collapsedGroups.has(group.key)) continue;
      const orderedTasks = viewConfig.sortBy
        ? sortTasksByColumn(
            group.tasks,
            viewConfig.sortBy,
            viewConfig.sortDirection ?? 'asc',
            customFields,
            { statusList, taskStatusOverrides, projectMap }
          )
        : group.tasks;
      for (const task of orderedTasks) {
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
  }, [
    groups,
    groupBy,
    collapsedGroups,
    viewConfig.subtasksMode,
    viewConfig.sortBy,
    viewConfig.sortDirection,
    customFields,
    statusList,
    taskStatusOverrides,
    projectMap,
    showClosedSubtasks,
    readOnly,
  ]);

  const displayedTaskList = useMemo(
    () =>
      flatRows
        .filter((r): r is Extract<FlatTableRow, { kind: 'task' }> => r.kind === 'task')
        .map((r) => r.task),
    [flatRows]
  );
  const displayedTaskListRef = useRef(displayedTaskList);
  displayedTaskListRef.current = displayedTaskList;

  const handleExportCsv = () => {
    if (displayedTaskList.length === 0) {
      appFeedback.info(isRtl ? 'لا توجد مهام لتصديرها' : 'No tasks to export');
      return;
    }
    const participantNames: Record<string, string> = {};
    for (const opt of assigneeOptions) {
      participantNames[opt.id] = opt.label;
    }
    downloadWorkTableXlsx({
      tasks: displayedTaskList,
      visibleColumns: viewConfig.visibleColumns,
      customFields: visibleCustomFields,
      dir,
      projects,
      statusList,
      taskStatusOverrides,
      participantNames,
      columnSummaries: viewConfig.columnSummaries,
      includeSummaryRow: true,
      sheetTitle: scopeTitle || (isRtl ? 'جدول المهام' : 'Work Tasks'),
      filenameBase: scopeTitle || 'work-table',
    });
    appFeedback.notify({
      type: 'success',
      dir,
      title: isRtl ? 'تم تصدير ملف Excel بنجاح' : 'Excel exported successfully',
      description: isRtl
        ? `تم تصدير ${displayedTaskList.length} مهمة بصيغة .xlsx منسّقة.`
        : `Exported ${displayedTaskList.length} tasks as styled .xlsx.`,
    });
  };

  const isFillActive = Boolean(fillDrag);
  useEffect(() => {
    if (!isFillActive) return;
    const prevCursor = document.body.style.cursor;
    const prevSelect = document.body.style.userSelect;
    document.body.style.cursor = 'crosshair';
    document.body.style.userSelect = 'none';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        fillDragRef.current = null;
        setFillDrag(null);
      } else if (e.key === 'Alt') {
        setFillDrag((prev) => (prev ? { ...prev, altKey: true } : null));
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Alt') {
        setFillDrag((prev) => (prev ? { ...prev, altKey: false } : null));
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      const curr = fillDragRef.current;
      if (!curr) return;
      const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      const cellEl = el?.closest('[data-fill-col][data-fill-idx]') as HTMLElement | null;
      if (!cellEl) return;
      if (cellEl.dataset.fillCol !== curr.colKey) return;
      const idx = Number(cellEl.dataset.fillIdx);
      if (Number.isFinite(idx) && idx !== curr.currentIdx) {
        setFillDrag((prev) => (prev ? { ...prev, currentIdx: idx, altKey: e.altKey } : null));
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      const curr = fillDragRef.current;
      fillDragRef.current = null;
      setFillDrag(null);
      if (!curr || curr.currentIdx === curr.sourceIdx || !onBatchPatchTasks) return;

      const list = displayedTaskListRef.current;
      const sourceTask = list[curr.sourceIdx];
      if (!sourceTask || sourceTask.id !== curr.sourceTaskId) return;

      const stepDirection: 1 | -1 = curr.currentIdx > curr.sourceIdx ? 1 : -1;
      const targets: LifeTask[] = [];
      for (
        let i = curr.sourceIdx + stepDirection;
        stepDirection === 1 ? i <= curr.currentIdx : i >= curr.currentIdx;
        i += stepDirection
      ) {
        const t = list[i];
        if (t) targets.push(t);
      }
      if (targets.length === 0) return;

      const autoIncrement = e.altKey || curr.altKey;
      const patches = buildFillPatches(sourceTask, targets, curr.colKey, {
        customFields,
        statusList,
        taskStatusOverrides,
        stepDirection,
        autoIncrement,
      });
      if (patches.length === 0) return;

      const count = patches.length;
      const labelEn = autoIncrement
        ? `Auto-filled ${count} rows (series)`
        : `Filled ${count} rows`;
      const labelAr = autoIncrement
        ? `تعبئة تسلسلية لـ ${count} صفوف`
        : `تعبئة ${count} صفوف`;
      void onBatchPatchTasks(patches, labelEn, labelAr);
    };
    const onPointerCancel = () => {
      fillDragRef.current = null;
      setFillDrag(null);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevSelect;
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
    };
  }, [isFillActive, onBatchPatchTasks, customFields, statusList, taskStatusOverrides]);

  const getFillCellClasses = (colKey: string, zeroBasedIdx: number): string => {
    if (!fillDrag || fillDrag.colKey !== colKey) return '';
    if (zeroBasedIdx === fillDrag.sourceIdx) {
      return 'ring-2 ring-inset ring-[var(--cu-accent)] bg-[var(--cu-accent-soft)]/35 z-[1]';
    }
    const minIdx = Math.min(fillDrag.sourceIdx, fillDrag.currentIdx);
    const maxIdx = Math.max(fillDrag.sourceIdx, fillDrag.currentIdx);
    if (zeroBasedIdx < minIdx || zeroBasedIdx > maxIdx) return '';
    const isBottomEdge = zeroBasedIdx === maxIdx && fillDrag.currentIdx > fillDrag.sourceIdx;
    const isTopEdge = zeroBasedIdx === minIdx && fillDrag.currentIdx < fillDrag.sourceIdx;
    return cn(
      'border-x-2 border-dashed border-[var(--cu-accent)] bg-[var(--cu-accent-soft)]/22 z-[1]',
      isBottomEdge && 'border-b-2',
      isTopEdge && 'border-t-2'
    );
  };

  const renderFillHandleDot = (colKey: string, taskId: string, zeroBasedIdx: number) => {
    if (isMobile || readOnly || calculateMode || !onBatchPatchTasks) return null;
    if (!isFillableColumn(colKey, customFields)) return null;
    const isSource = fillDrag?.colKey === colKey && fillDrag.sourceIdx === zeroBasedIdx;
    return (
      <button
        type="button"
        tabIndex={-1}
        aria-label={isRtl ? 'اسحب لتعبئة الصفوف التالية' : 'Drag to fill cells'}
        title={isRtl ? 'اسحب للتعبئة · مع Alt للتسلسل' : 'Drag to fill · hold Alt for series'}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          setFillDrag({
            colKey,
            sourceTaskId: taskId,
            sourceIdx: zeroBasedIdx,
            currentIdx: zeroBasedIdx,
            altKey: e.altKey,
          });
        }}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        className={cn(
          'hidden md:block absolute -bottom-[3px] -end-[3px] w-[8px] h-[8px] rounded-[2px] bg-[var(--cu-accent)] border border-white dark:border-slate-900 shadow-sm cursor-crosshair z-[calc(var(--z-sticky)+1)] transition-opacity',
          isSource ? 'opacity-100 scale-110' : 'opacity-0 group-hover/cell:opacity-100'
        )}
      />
    );
  };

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

    const groupTaskIds = flatRows
      .filter(
        (r): r is Extract<FlatTableRow, { kind: 'task' }> =>
          r.kind === 'task' && r.group.key === activeRow.group.key
      )
      .map((r) => r.task.id);
    const oldIdx = groupTaskIds.indexOf(activeRow.task.id);
    const newIdx = groupTaskIds.indexOf(overRow.task.id);
    if (oldIdx === -1 || newIdx === -1) return;
    if (viewConfig.sortBy) {
      onChangeViewConfig({ sortBy: null, sortDirection: 'asc' });
      appFeedback.info(isRtl ? 'تم حفظ الترتيب اليدوي' : 'Switched to manual row order');
    }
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
              isInDailyPlan={dailyPlanTaskIds?.has(task.id)}
              onToggleDailyPlan={onToggleDailyPlan}
              customFields={visibleCustomFields}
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
          {visibleCustomFields
            .filter((cf) => cf.type === 'money' || cf.type === 'number' || cf.type === 'formula')
            .slice(0, 2)
            .map((cf) => {
              const op = getColumnSummaryOp(`cf:${cf.id}`, cf.type, cf.formula?.format);
              if (op === 'none') return null;
              const nums = row.group.tasks.map((t) =>
                evaluateCustomFieldNumericValue(cf, t, customFields)
              );
              const val = computeNumericSummary(nums, op);
              if (val === null) return null;
              const kind = getCustomFieldNumericKind(cf) ?? 'number';
              const formatted = formatSummaryResult(
                val,
                op,
                kind,
                getCustomFieldCurrency(cf),
                dir
              );
              return (
                <span
                  key={cf.id}
                  className="text-[10.5px] font-mono font-bold px-1.5 py-0.5 rounded bg-[var(--cu-bg-surface)] border border-[var(--cu-border)] text-[var(--cu-text-secondary)] tabular-nums"
                >
                  {cf.name}: {formatted}
                </span>
              );
            })}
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
    const canDragRow =
      !readOnly &&
      !isMobile &&
      !shouldVirtualize &&
      Boolean(onReorderTasks);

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
                  title={isRtl ? 'اسحب لإعادة ترتيب الصف' : 'Drag to reorder row'}
                  className="hidden md:flex w-3.5 h-6 -ms-1 items-center justify-center text-[var(--cu-text-muted)] opacity-30 group-hover:opacity-80 hover:!opacity-100 cursor-grab active:cursor-grabbing shrink-0 transition-opacity"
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
                    'hidden md:flex md:w-6 md:h-6 rounded items-center justify-center shrink-0 cursor-pointer transition-all',
                    dailyPlanTaskIds?.has(task.id)
                      ? 'text-amber-500 bg-amber-500/15 opacity-100'
                      : 'md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 text-[var(--cu-text-muted)] hover:text-amber-500 hover:bg-amber-500/10'
                  )}
                >
                  <Sun className="w-3 h-3" />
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
              const isNumericBuiltin = colId === 'estimate' || colId === 'tracked';
              const builtinNum =
                colId === 'estimate'
                  ? typeof task.estimatedMinutes === 'number'
                    ? task.estimatedMinutes
                    : null
                  : colId === 'tracked'
                  ? typeof task.actualMinutes === 'number'
                    ? task.actualMinutes
                    : null
                  : null;
              const calcKey = `${task.id}:${colId}`;
              const isCalcSelected = Boolean(selectedCalcCells[calcKey]);
              const zeroBasedIdx = index - 1;
              return (
                <div
                  key={colId}
                  data-fill-col={colId}
                  data-fill-idx={zeroBasedIdx}
                  style={colWidthStyle}
                  onPointerDownCapture={(e) => {
                    if (
                      isNumericBuiltin &&
                      builtinNum !== null &&
                      (calculateMode || e.ctrlKey || e.metaKey || e.shiftKey)
                    ) {
                      e.preventDefault();
                      e.stopPropagation();
                      handleCalcPointerDown(e, task.id, colId, builtinNum, 'minutes');
                    }
                  }}
                  onPointerEnter={() => {
                    if (isNumericBuiltin && builtinNum !== null) {
                      handleCalcPointerEnter(task.id, colId, builtinNum, 'minutes');
                    }
                  }}
                  onClickCapture={(e) => {
                    if (
                      isNumericBuiltin &&
                      builtinNum !== null &&
                      (calculateMode || e.ctrlKey || e.metaKey || e.shiftKey)
                    ) {
                      e.preventDefault();
                      e.stopPropagation();
                    }
                  }}
                  className={cn(
                    'relative group/cell shrink-0 px-1.5 flex items-center border-e border-[var(--cu-border)]/70 min-w-0',
                    !colWidthStyle && getColumnWidthClass(colId),
                    isCalcSelected && 'ring-2 ring-inset ring-[var(--cu-accent)] bg-[var(--cu-accent-soft)]/70',
                    calculateMode && isNumericBuiltin && builtinNum !== null && 'cursor-pointer select-none',
                    getFillCellClasses(colId, zeroBasedIdx)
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
                  {renderFillHandleDot(colId, task.id, zeroBasedIdx)}
                </div>
              );
            })}

            {/* Custom Field Cells */}
            {visibleCustomFields.map((cf) => {
              const colKey = `cf:${cf.id}` as WorkResizableColumnKey;
              const cfWidthStyle = getColumnWidthStyle(colKey);
              const calcKey = `${task.id}:${colKey}`;
              const isCalcSelected = Boolean(selectedCalcCells[calcKey]);
                  const numericKind = getCustomFieldNumericKind(cf);
                  const numericCurrency = getCustomFieldCurrency(cf);
                  const zeroBasedIdx = index - 1;
                  return (
                <div
                  key={cf.id}
                  data-fill-col={colKey}
                  data-fill-idx={zeroBasedIdx}
                  style={cfWidthStyle}
                  className={cn(
                    'relative group/cell shrink-0 px-1.5 flex items-center border-e border-[var(--cu-border)]/70 min-w-0',
                    !cfWidthStyle && 'w-32',
                    getFillCellClasses(colKey, zeroBasedIdx)
                  )}
                >
                  <WorkCustomFieldCell
                    field={cf}
                    value={task.customFieldValues?.[cf.id]}
                    allFields={customFields}
                    task={task}
                    dir={dir}
                    readOnly={readOnly}
                    calculateMode={calculateMode}
                    isSelectedForCalc={isCalcSelected}
                    onPointerDownForCalc={
                      numericKind
                        ? (e, num) =>
                            handleCalcPointerDown(e, task.id, colKey, num, numericKind, numericCurrency)
                        : undefined
                    }
                    onPointerEnterForCalc={
                      numericKind
                        ? (num) =>
                            handleCalcPointerEnter(task.id, colKey, num, numericKind, numericCurrency)
                        : undefined
                    }
                    onChange={(nextVal) => handleUpdateCustomFieldValue(task, cf.id, nextVal)}
                  />
                  {renderFillHandleDot(colKey, task.id, zeroBasedIdx)}
                </div>
              );
            })}

            {/* Spacer under trailing Export + '+' buttons */}
            <div className="w-[72px] shrink-0" />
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

      {/* Active Column Sort Indicator (1-click clear back to manual order) */}
      {viewConfig.sortBy && (() => {
        const sortColLabel =
          viewConfig.sortBy === 'name'
            ? isRtl ? 'الاسم' : 'Name'
            : viewConfig.sortBy.startsWith('cf:')
            ? customFields.find((f) => f.id === viewConfig.sortBy?.slice(3))?.name ||
              (isRtl ? 'حقل مخصص' : 'Custom Field')
            : isRtl
            ? WORK_COLUMN_MAP[viewConfig.sortBy as WorkColumnId]?.labelAr
            : WORK_COLUMN_MAP[viewConfig.sortBy as WorkColumnId]?.labelEn;
        return (
          <div className="shrink-0 flex items-center gap-2 px-1">
            <button
              type="button"
              onClick={() => onChangeViewConfig({ sortBy: null, sortDirection: 'asc' })}
              className="h-6 px-2 rounded-md border border-[var(--cu-accent)]/35 bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--cu-accent-soft)]/80 transition-colors"
              title={isRtl ? 'إلغاء الترتيب والعودة للترتيب اليدوي' : 'Clear sort (manual order)'}
            >
              {viewConfig.sortDirection === 'desc' ? (
                <ArrowDown className="w-3 h-3 shrink-0" />
              ) : (
                <ArrowUp className="w-3 h-3 shrink-0" />
              )}
              <span>
                {isRtl ? `مرتّب حسب: ${sortColLabel}` : `Sorted by: ${sortColLabel}`}
              </span>
              <X className="w-3 h-3 shrink-0 opacity-75" />
            </button>
          </div>
        );
      })()}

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
                  <button
                    type="button"
                    onClick={() => handleToggleSort('name')}
                    className={cn(
                      'inline-flex items-center gap-1 cursor-pointer hover:text-[var(--cu-text-primary)] transition-colors',
                      getSortDirFor('name') && 'text-[var(--cu-accent)]'
                    )}
                  >
                    <span>{isRtl ? 'الاسم' : 'Name'}</span>
                    {getSortDirFor('name') === 'asc' && <ArrowUp className="w-3 h-3 shrink-0" />}
                    {getSortDirFor('name') === 'desc' && <ArrowDown className="w-3 h-3 shrink-0" />}
                  </button>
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
                        sortDir={getSortDirFor(colId)}
                        onToggleSort={() => handleToggleSort(colId)}
                        onResizePointerDown={(e) => startColumnResize(colId, e)}
                        onResizeDoubleClick={() => resetColumnWidth(colId)}
                      />
                    );
                  })}
                </SortableContext>

                {/* Visible Custom Field Headers */}
                {visibleCustomFields.map((cf) => {
                  const colKey = `cf:${cf.id}` as WorkResizableColumnKey;
                  const cfWidthStyle = getColumnWidthStyle(colKey);
                  return (
                    <div
                      key={cf.id}
                      style={cfWidthStyle}
                      className={cn(
                        'relative group/cfhdr shrink-0 px-2 border-e border-[var(--cu-border)]/70 min-h-11 md:min-h-9 flex items-center justify-between gap-1 select-none',
                        !cfWidthStyle && 'w-32'
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleSort(colKey)}
                        title={
                          cf.type === 'formula' && cf.formula
                            ? `fx: ${describeFormulaExpression(cf.formula, customFields, dir)}`
                            : cf.name
                        }
                        className={cn(
                          'flex items-center gap-1 flex-1 min-w-0 cursor-pointer text-start hover:text-[var(--cu-text-primary)] transition-colors',
                          getSortDirFor(colKey) && 'text-[var(--cu-accent)]'
                        )}
                      >
                        {cf.type === 'formula' && (
                          <span className="text-[9px] font-mono font-bold px-1 py-0.5 rounded bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] leading-none shrink-0">
                            fx
                          </span>
                        )}
                        <span dir="auto" className="truncate flex-1 min-w-0">
                          {cf.name}
                        </span>
                        {getSortDirFor(colKey) === 'asc' && <ArrowUp className="w-3 h-3 shrink-0" />}
                        {getSortDirFor(colKey) === 'desc' && <ArrowDown className="w-3 h-3 shrink-0" />}
                      </button>
                      {canManageCustomFields && onEditCustomField && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditCustomField(cf);
                          }}
                          aria-label={isRtl ? 'تعديل الحقل' : 'Edit field'}
                          className="w-5 h-5 rounded flex items-center justify-center opacity-0 group-hover/cfhdr:opacity-100 text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] hover:bg-[var(--cu-accent-soft)] cursor-pointer shrink-0 transition-opacity"
                        >
                          <Pencil className="w-2.5 h-2.5" />
                        </button>
                      )}
                      {!isMobile && (
                        <ColumnResizeHandle
                          label={isRtl ? 'اسحب لتغيير عرض العمود (نقر مزدوج لإعادة الضبط)' : 'Drag to resize column (double-click to reset)'}
                          isResizing={resizingCol?.key === colKey}
                          onPointerDown={(e) => startColumnResize(colKey, e)}
                          onDoubleClick={() => resetColumnWidth(colKey)}
                        />
                      )}
                    </div>
                  );
                })}

                {/* Trailing Export CSV & '+' Show/Hide Columns buttons */}
                <div className="w-[72px] shrink-0 flex items-center justify-center gap-0.5 px-1">
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    aria-label={isRtl ? 'تصدير الجدول إلى Excel (.xlsx)' : 'Export table to Excel (.xlsx)'}
                    title={isRtl ? 'تصدير إلى Excel (.xlsx)' : 'Export to Excel (.xlsx)'}
                    className="min-w-11 min-h-11 md:min-w-7 md:min-h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-500/10 cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  <WorkColumnsPopover
                    dir={dir}
                    visibleColumns={viewConfig.visibleColumns}
                    onToggleColumn={handleToggleColumn}
                    customFields={customFields}
                    hiddenCustomFieldIds={viewConfig.hiddenCustomFieldIds}
                    onToggleCustomField={handleToggleCustomFieldVisibility}
                    onAddCustomField={onAddCustomField}
                    onEditCustomField={
                      onEditCustomField
                        ? (field) => {
                            const full = customFields.find((c) => c.id === field.id);
                            if (full) onEditCustomField(full);
                          }
                        : undefined
                    }
                    canManageCustomFields={canManageCustomFields}
                    trigger={
                      <button
                        type="button"
                        aria-label={isRtl ? 'إظهار / إخفاء الأعمدة وإضافة حقول مخصصة' : 'Show / Hide Columns & Custom Fields'}
                        title={isRtl ? 'إظهار / إخفاء الأعمدة وإضافة حقول مخصصة' : 'Show / Hide Columns & Custom Fields'}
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
            {/* Sticky Column Footer Summary Row */}
            {hasAnySummaryColumn && allShownTasks.length > 0 && (
              <div className="sticky bottom-0 z-[calc(var(--z-sticky)+1)] flex items-center min-h-9 border-t border-[var(--cu-border-strong)] bg-[var(--cu-bg-app)]/95 backdrop-blur-[6px] text-[11px]">
                <div
                  style={nameWidthStyle}
                  className={cn(
                    'sticky start-0 z-[calc(var(--z-sticky)+2)] shrink-0 px-2.5 flex items-center justify-between gap-2 bg-[var(--cu-bg-app)]/95 border-e border-[var(--cu-border)] min-h-9',
                    !nameWidthStyle && 'w-[224px] sm:w-[280px] lg:w-[320px]'
                  )}
                >
                  <span className="font-bold text-[var(--cu-text-muted)]">
                    {isRtl ? 'ملخّص الأعمدة' : 'Summary'}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      title={isRtl ? 'تصدير إلى Excel (.xlsx)' : 'Export to Excel (.xlsx)'}
                      className="h-6 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[10.5px] font-bold text-[var(--cu-text-secondary)] hover:border-emerald-500/50 hover:text-emerald-600 dark:hover:text-emerald-400 inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Download className="w-3 h-3" />
                      <span>Excel</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={calculateMode}
                      onClick={() => {
                        setCalculateMode((prev) => {
                          if (prev) setSelectedCalcCells({});
                          return !prev;
                        });
                      }}
                      title={isRtl ? 'تحديد خلايا رقمية للجمع الفوري' : 'Select numeric cells to calculate'}
                      className={cn(
                        'h-6 px-2 rounded-md border text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors',
                        calculateMode
                          ? 'border-[var(--cu-accent)] bg-[var(--cu-accent)] text-white'
                          : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:border-[var(--cu-accent)] hover:text-[var(--cu-accent)]'
                      )}
                    >
                      <Calculator className="w-3 h-3" />
                      <span>{isRtl ? 'تحديد للجمع' : 'Calculate'}</span>
                    </button>
                  </div>
                </div>

                {viewConfig.visibleColumns.map((colId) => {
                  const colWidthStyle = getColumnWidthStyle(colId);
                  const isNumeric = colId === 'estimate' || colId === 'tracked';
                  if (!isNumeric) {
                    return (
                      <div
                        key={colId}
                        style={colWidthStyle}
                        className={cn('shrink-0 border-e border-[var(--cu-border)]/70 min-h-9', !colWidthStyle && getColumnWidthClass(colId))}
                      />
                    );
                  }
                  const op = getColumnSummaryOp(colId);
                  const nums = allShownTasks.map((t) =>
                    colId === 'estimate'
                      ? typeof t.estimatedMinutes === 'number'
                        ? t.estimatedMinutes
                        : null
                      : typeof t.actualMinutes === 'number'
                      ? t.actualMinutes
                      : null
                  );
                  const summaryVal = computeNumericSummary(nums, op);
                  const formatted = formatSummaryResult(summaryVal, op, 'minutes', undefined, dir);
                  const opMeta = SUMMARY_OP_OPTIONS.find((o) => o.op === op) ?? SUMMARY_OP_OPTIONS[5];
                  return (
                    <div
                      key={colId}
                      style={colWidthStyle}
                      className={cn('shrink-0 px-1.5 flex items-center justify-end border-e border-[var(--cu-border)]/70 min-h-9', !colWidthStyle && getColumnWidthClass(colId))}
                    >
                      <Popover>
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            className="w-full h-7 px-1.5 rounded flex items-center justify-end gap-1 text-[11px] font-mono tabular-nums hover:bg-black/[0.05] dark:hover:bg-white/[0.07] cursor-pointer truncate"
                          >
                            {op === 'none' ? (
                              <span className="text-[var(--cu-text-muted)] text-[10px]">
                                {isRtl ? 'حساب' : 'Calc'}
                              </span>
                            ) : (
                              <>
                                <span className="text-[9.5px] font-sans text-[var(--cu-text-muted)]">
                                  {isRtl ? opMeta.shortAr : opMeta.shortEn}
                                </span>
                                <span className="font-bold text-[var(--cu-text-primary)] truncate">
                                  {formatted || '-'}
                                </span>
                              </>
                            )}
                          </button>
                        </PopoverTrigger>
                        <PopoverContent
                          data-work-popover="true"
                          dir={dir}
                          align="end"
                          className="w-40 p-1 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-xl z-[var(--z-popover)] space-y-0.5"
                        >
                          {SUMMARY_OP_OPTIONS.map((opt) => (
                            <button
                              key={opt.op}
                              type="button"
                              onClick={() => setColumnSummaryOp(colId, opt.op)}
                              className="w-full min-h-8 px-2 rounded-md flex items-center justify-between text-xs hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                            >
                              <span>{isRtl ? opt.labelAr : opt.labelEn}</span>
                              {op === opt.op && <Check className="w-3.5 h-3.5 text-[var(--cu-accent)]" />}
                            </button>
                          ))}
                        </PopoverContent>
                      </Popover>
                    </div>
                  );
                })}

                {visibleCustomFields.map((cf) => {
                  const colKey = `cf:${cf.id}` as WorkResizableColumnKey;
                  const cfWidthStyle = getColumnWidthStyle(colKey);
                  const numericKind = getCustomFieldNumericKind(cf);
                  if (!numericKind) {
                    return (
                      <div
                        key={cf.id}
                        style={cfWidthStyle}
                        className={cn('shrink-0 border-e border-[var(--cu-border)]/70 min-h-9', !cfWidthStyle && 'w-32')}
                      />
                    );
                  }
                  const op = getColumnSummaryOp(colKey, cf.type, cf.formula?.format);
                  const nums = allShownTasks.map((t) =>
                    evaluateCustomFieldNumericValue(cf, t, customFields)
                  );
                  const summaryVal = computeNumericSummary(nums, op);
                  const formatted = formatSummaryResult(
                    summaryVal,
                    op,
                    numericKind,
                    getCustomFieldCurrency(cf),
                    dir
                  );
                  const opMeta = SUMMARY_OP_OPTIONS.find((o) => o.op === op) ?? SUMMARY_OP_OPTIONS[5];
                  return (
                    <div
                      key={cf.id}
                      style={cfWidthStyle}
                      className={cn('shrink-0 px-1.5 flex items-center justify-end border-e border-[var(--cu-border)]/70 min-h-9', !cfWidthStyle && 'w-32')}
                    >
                      <Popover>
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            className="w-full h-7 px-1.5 rounded flex items-center justify-end gap-1 text-[11px] font-mono tabular-nums hover:bg-black/[0.05] dark:hover:bg-white/[0.07] cursor-pointer truncate"
                          >
                            {op === 'none' ? (
                              <span className="text-[var(--cu-text-muted)] text-[10px]">
                                {isRtl ? 'حساب' : 'Calc'}
                              </span>
                            ) : (
                              <>
                                <span className="text-[9.5px] font-sans text-[var(--cu-text-muted)]">
                                  {isRtl ? opMeta.shortAr : opMeta.shortEn}
                                </span>
                                <span className="font-bold text-[var(--cu-text-primary)] truncate">
                                  {formatted || '-'}
                                </span>
                              </>
                            )}
                          </button>
                        </PopoverTrigger>
                        <PopoverContent
                          data-work-popover="true"
                          dir={dir}
                          align="end"
                          className="w-40 p-1 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-xl z-[var(--z-popover)] space-y-0.5"
                        >
                          {SUMMARY_OP_OPTIONS.map((opt) => (
                            <button
                              key={opt.op}
                              type="button"
                              onClick={() => setColumnSummaryOp(colKey, opt.op)}
                              className="w-full min-h-8 px-2 rounded-md flex items-center justify-between text-xs hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                            >
                              <span>{isRtl ? opt.labelAr : opt.labelEn}</span>
                              {op === opt.op && <Check className="w-3.5 h-3.5 text-[var(--cu-accent)]" />}
                            </button>
                          ))}
                        </PopoverContent>
                      </Popover>
                    </div>
                  );
                })}

                <div className="w-[72px] shrink-0" />
              </div>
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

      {/* Floating Fill Handle Drag Indicator */}
      {fillDrag && fillDrag.currentIdx !== fillDrag.sourceIdx && (
        <div
          dir={dir}
          className="fixed bottom-16 md:bottom-4 start-1/2 -translate-x-1/2 z-[var(--z-overlay)] px-3 py-1.5 rounded-xl border border-[var(--cu-accent)] bg-[var(--cu-bg-elevated)]/95 backdrop-blur-md shadow-2xl text-xs font-bold text-[var(--cu-text-primary)] flex items-center gap-2 pointer-events-none"
        >
          <span className="w-2 h-2 rounded-[2px] bg-[var(--cu-accent)]" />
          <span className="tabular-nums">
            {fillDrag.altKey
              ? isRtl
                ? `تعبئة تسلسلية (${Math.abs(fillDrag.currentIdx - fillDrag.sourceIdx)} صفوف)`
                : `Auto-fill series (${Math.abs(fillDrag.currentIdx - fillDrag.sourceIdx)} rows)`
              : isRtl
              ? `تعبئة ${Math.abs(fillDrag.currentIdx - fillDrag.sourceIdx)} صفوف · Alt للتسلسل`
              : `Fill ${Math.abs(fillDrag.currentIdx - fillDrag.sourceIdx)} rows · Alt for series`}
          </span>
        </div>
      )}

      {/* Floating Excel-style Selected Cells Calculator Bar */}
      {calcStats && (
        <div
          dir={dir}
          className="fixed bottom-16 md:bottom-4 start-1/2 -translate-x-1/2 z-[var(--z-overlay)] max-w-[94vw] px-3 py-2 rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)]/95 backdrop-blur-md shadow-2xl flex items-center gap-3 flex-wrap text-xs"
        >
          <span className="inline-flex items-center gap-1.5 font-bold text-[var(--cu-accent)]">
            <Calculator className="w-3.5 h-3.5" />
            <span className="tabular-nums">
              {isRtl ? `${calcStats.count} خلايا` : `${calcStats.count} cells`}
            </span>
          </span>
          {calcDisplayMeta.kind !== 'percent' && (
            <span className="text-[var(--cu-text-secondary)] font-mono tabular-nums">
              <strong className="font-sans text-[var(--cu-text-muted)] me-1">
                {isRtl ? 'المجموع:' : 'Sum:'}
              </strong>
              <strong className="text-[var(--cu-text-primary)]">
                {formatSummaryResult(calcStats.sum, 'sum', calcDisplayMeta.kind, calcDisplayMeta.currency, dir)}
              </strong>
            </span>
          )}
          <span className="text-[var(--cu-text-secondary)] font-mono tabular-nums">
            <strong className="font-sans text-[var(--cu-text-muted)] me-1">
              {isRtl ? 'المتوسط:' : 'Avg:'}
            </strong>
            <strong className={cn(calcDisplayMeta.kind === 'percent' && 'text-[var(--cu-text-primary)]')}>
              {formatSummaryResult(calcStats.avg, 'avg', calcDisplayMeta.kind, calcDisplayMeta.currency, dir)}
            </strong>
          </span>
          {calcDisplayMeta.kind === 'percent' && (
            <span className="hidden sm:inline text-[var(--cu-text-secondary)] font-mono tabular-nums">
              <strong className="font-sans text-[var(--cu-text-muted)] me-1">
                {isRtl ? 'الأقل:' : 'Min:'}
              </strong>
              {formatSummaryResult(calcStats.min, 'min', calcDisplayMeta.kind, calcDisplayMeta.currency, dir)}
            </span>
          )}
          <span className="hidden sm:inline text-[var(--cu-text-secondary)] font-mono tabular-nums">
            <strong className="font-sans text-[var(--cu-text-muted)] me-1">
              {isRtl ? 'الأعلى:' : 'Max:'}
            </strong>
            {formatSummaryResult(calcStats.max, 'max', calcDisplayMeta.kind, calcDisplayMeta.currency, dir)}
          </span>
          <button
            type="button"
            onClick={() => {
              const targetVal = calcDisplayMeta.kind === 'percent' ? calcStats.avg : calcStats.sum;
              const raw =
                calcDisplayMeta.kind === 'money'
                  ? formatMoneyValue(targetVal, calcDisplayMeta.currency, dir)
                  : calcDisplayMeta.kind === 'percent'
                  ? formatPercentValue(targetVal)
                  : formatNumberValue(targetVal);
              void navigator.clipboard.writeText(raw).then(() => {
                appFeedback.success(
                  isRtl
                    ? calcDisplayMeta.kind === 'percent'
                      ? `تم نسخ المتوسط: ${raw}`
                      : `تم نسخ المجموع: ${raw}`
                    : calcDisplayMeta.kind === 'percent'
                    ? `Copied avg: ${raw}`
                    : `Copied sum: ${raw}`
                );
              });
            }}
            className="h-7 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-accent-soft)] hover:text-[var(--cu-accent)] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Copy className="w-3 h-3" />
            <span>{isRtl ? 'نسخ' : 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedCalcCells({});
              setCalculateMode(false);
            }}
            aria-label={isRtl ? 'مسح التحديد' : 'Clear selection'}
            className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
});
WorkTableView.displayName = 'WorkTableView';
