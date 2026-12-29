import React, { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckSquare,
  Clock,
  Flag,
  Paperclip,
  Plus,
  Repeat2,
  UserRound,
} from 'lucide-react';
import { Input } from '../../../components/ui/input';
import { DatePicker } from '../../../components/ui/date-picker';
import { cn } from '../../../lib/utils';
import type { LifeProject, LifeTask, TaskPriority, TaskStatus, Workstream } from '../../../types';
import {
  CLICKUP_PRIORITY_MAP,
  CLICKUP_STATUS_MAP,
  formatMinutesCompact,
} from '../design/clickupTokens';
import { normalizeTaskStatus } from '../focus/focusEngine';
import { ClickUpDateRangePicker } from './ClickUpDateRangePicker';
import { WorkAssigneePopover, type WorkAssigneeOption } from './WorkAssigneePopover';
import { WorkCompactSelect } from './WorkCompactSelect';
import { WorkTagsPopover } from './WorkTagsPopover';
import {
  buildPriorityOptions,
  buildStatusOptions,
} from './workTaskCellHelpers';
import {
  resolveTaskStatusKey,
  type WorkCustomStatus,
  getContrastInkClass,
} from './workStatusConfig';
import type { WorkColumnId } from './workViewPrefs';
import {
  computeTaskAutoProgress,
  formatRelativeDueDate,
  getBlockedByCount,
  getSubtaskStats,
  getTaskTrackedMinutes,
  resolveTaskWorkstreamId,
} from './workWorkspaceEngine';

export interface QuickAddSubmitPayload {
  title: string;
  groupKey: string;
  priority?: TaskPriority;
  dueDate?: string;
  startDate?: string;
  assignedUserId?: string;
  tags?: string[];
}

function buildCustomStatusOptions(
  statusList: WorkCustomStatus[],
  dir: 'ltr' | 'rtl'
) {
  const isRtl = dir === 'rtl';
  return statusList.map((s) => ({
    value: s.id,
    label: s.label,
    color: s.color,
    group:
      s.category === 'not_started'
        ? isRtl ? 'لم تبدأ' : 'Not started'
        : s.category === 'closed'
        ? isRtl ? 'مكتملة' : 'Closed'
        : isRtl ? 'نشطة' : 'Active',
  }));
}

interface WorkTaskStatusButtonProps {
  task: LifeTask;
  dir: 'ltr' | 'rtl';
  readOnly?: boolean;
  statusList?: WorkCustomStatus[];
  taskStatusOverrides?: Record<string, string>;
  onChangeTaskStatus?: (taskId: string, status: WorkCustomStatus) => Promise<void>;
  onPatchTask: (taskId: string, patch: Partial<LifeTask>, promptWaiting?: boolean) => Promise<void>;
}

export const WorkTaskStatusSquare: React.FC<WorkTaskStatusButtonProps> = ({
  task,
  dir,
  readOnly = false,
  statusList,
  taskStatusOverrides,
  onChangeTaskStatus,
  onPatchTask,
}) => {
  const status = normalizeTaskStatus(task);
  const activeCustom =
    statusList && statusList.length > 0
      ? statusList.find((s) => s.id === resolveTaskStatusKey(task, statusList, taskStatusOverrides ?? {}))
      : undefined;
  const meta = CLICKUP_STATUS_MAP[status];
  const color = activeCustom?.color ?? meta.color;
  const isDone = activeCustom ? activeCustom.category === 'closed' : status === 'DONE';
  const statusOptions = useMemo(
    () => (statusList && statusList.length > 0 ? buildCustomStatusOptions(statusList, dir) : buildStatusOptions(dir)),
    [statusList, dir]
  );
  const activeValue = activeCustom?.id ?? status;

  const handleSelect = (next: string) => {
    const customMatch = statusList?.find((s) => s.id === next);
    if (customMatch && onChangeTaskStatus) {
      void onChangeTaskStatus(task.id, customMatch);
      return;
    }
    const nextStatus = (customMatch?.coreStatus ?? next) as TaskStatus;
    void onPatchTask(
      task.id,
      {
        status: nextStatus,
        isCompleted: nextStatus === 'DONE',
        completedAt: nextStatus === 'DONE' ? task.completedAt || new Date().toISOString() : undefined,
      },
      nextStatus === 'WAITING' && status !== 'WAITING'
    );
  };

  const isActive = activeCustom ? activeCustom.category === 'active' : status === 'IN_PROGRESS' || status === 'WAITING' || status === 'IN_REVIEW';

  const renderSquare = (extraClass = '') => (
    <span
      className={cn(
        'w-4 h-4 rounded-[4px] flex items-center justify-center shrink-0 transition-transform hover:scale-105',
        extraClass
      )}
      style={
        isDone || isActive
          ? { backgroundColor: color, border: `1.5px solid ${color}` }
          : { backgroundColor: 'transparent', border: `1.5px dashed ${color}` }
      }
    >
      {isDone && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
      {!isDone && isActive && (
        <span className="w-1.5 h-1.5 rounded-[1.5px] bg-white/95" />
      )}
    </span>
  );

  if (readOnly) {
    return renderSquare();
  }

  return (
    <div onClick={(e) => e.stopPropagation()} className="shrink-0 flex items-center justify-center">
      <WorkCompactSelect
        dir={dir}
        value={activeValue}
        onChange={handleSelect}
        options={statusOptions}
        searchable={false}
        menuWidth={184}
        ariaLabel={dir === 'rtl' ? 'الحالة' : 'Status'}
        className="w-7 h-7 md:w-6 md:h-6 p-0 bg-transparent hover:bg-transparent border-0 flex items-center justify-center"
        renderTrigger={() => renderSquare('mx-auto')}
      />
    </div>
  );
};

interface WorkTaskFieldCellProps {
  colId: WorkColumnId;
  task: LifeTask;
  dir: 'ltr' | 'rtl';
  readOnly?: boolean;
  projectMap: Map<string, LifeProject>;
  workstreamMap: Map<string, Workstream>;
  taskMap: Map<string, LifeTask>;
  assigneeOptions: WorkAssigneeOption[];
  availableTags: string[];
  showTaskLocations?: boolean;
  statusList?: WorkCustomStatus[];
  taskStatusOverrides?: Record<string, string>;
  onChangeTaskStatus?: (taskId: string, status: WorkCustomStatus) => Promise<void>;
  onPatchTask: (taskId: string, patch: Partial<LifeTask>, promptWaiting?: boolean) => Promise<void>;
}

export const WorkTaskFieldCell: React.FC<WorkTaskFieldCellProps> = ({
  colId,
  task,
  dir,
  readOnly = false,
  projectMap,
  workstreamMap,
  taskMap,
  assigneeOptions,
  availableTags,
  showTaskLocations = true,
  statusList,
  taskStatusOverrides,
  onChangeTaskStatus,
  onPatchTask,
}) => {
  const isRtl = dir === 'rtl';
  const [editingEstimate, setEditingEstimate] = useState(false);
  const [estimateDraft, setEstimateDraft] = useState('');
  const statusOptions = useMemo(
    () => (statusList && statusList.length > 0 ? buildCustomStatusOptions(statusList, dir) : buildStatusOptions(dir)),
    [statusList, dir]
  );
  const priorityOptions = useMemo(() => buildPriorityOptions(dir), [dir]);

  const status = normalizeTaskStatus(task);
  const isDone = status === 'DONE';
  const activeCustom =
    statusList && statusList.length > 0
      ? statusList.find((s) => s.id === resolveTaskStatusKey(task, statusList, taskStatusOverrides ?? {}))
      : undefined;
  const statusMeta = CLICKUP_STATUS_MAP[status];
  const priorityMeta = CLICKUP_PRIORITY_MAP[task.priority || 'medium'];

  const commitEstimate = async () => {
    setEditingEstimate(false);
    const trimmed = estimateDraft.trim();
    try {
      if (!trimmed) {
        await onPatchTask(task.id, { estimatedMinutes: undefined });
        return;
      }
      const parsed = Math.max(0, Math.round(Number(trimmed)));
      if (Number.isFinite(parsed)) {
        await onPatchTask(task.id, { estimatedMinutes: parsed > 0 ? parsed : undefined });
      }
    } catch (err) {
      console.error('Failed to update estimate:', err);
      toast.error(isRtl ? 'تعذر تحديث الوقت المتوقع' : 'Failed to update estimate');
    }
  };

  if (colId === 'status') {
    const label = activeCustom?.label ?? (isRtl ? statusMeta.labelAr : statusMeta.labelEn);
    const color = activeCustom?.color ?? statusMeta.color;
    return (
      <div onClick={(e) => e.stopPropagation()} className="min-w-0 w-full">
        <WorkCompactSelect
          dir={dir}
          value={activeCustom?.id ?? status}
          disabled={readOnly}
          onChange={(next) => {
            const customMatch = statusList?.find((s) => s.id === next);
            if (customMatch && onChangeTaskStatus) {
              void onChangeTaskStatus(task.id, customMatch);
              return;
            }
            const nextStatus = (customMatch?.coreStatus ?? next) as TaskStatus;
            void onPatchTask(
              task.id,
              {
                status: nextStatus,
                isCompleted: nextStatus === 'DONE',
                completedAt: nextStatus === 'DONE' ? task.completedAt || new Date().toISOString() : undefined,
              },
              nextStatus === 'WAITING' && status !== 'WAITING'
            );
          }}
          options={statusOptions}
          searchable={false}
          menuWidth={184}
          ariaLabel={isRtl ? 'الحالة' : 'Status'}
          className="min-h-11 md:min-h-6 md:h-6 px-1.5 border-0 bg-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
          renderTrigger={() => (
            <span
              className={cn('h-5 px-2 rounded-[4px] text-[10.5px] font-bold inline-flex items-center gap-1 truncate max-w-full', getContrastInkClass(color))}
              style={{ backgroundColor: color }}
            >
              <span className="truncate">{label}</span>
            </span>
          )}
        />
      </div>
    );
  }

  if (colId === 'assignee') {
    return (
      <div onClick={(e) => e.stopPropagation()} className="min-w-0 w-full flex justify-center md:justify-start">
        <WorkAssigneePopover
          dir={dir}
          mode="single"
          disabled={readOnly}
          value={task.assignedUserId}
          options={assigneeOptions}
          onChange={(nextUserId) => void onPatchTask(task.id, { assignedUserId: nextUserId })}
        />
      </div>
    );
  }

  if (colId === 'dueDate' || colId === 'startDate') {
    const isDueCol = colId === 'dueDate';
    const rel = formatRelativeDueDate(
      isDueCol ? task.dueDate : task.startDate,
      dir,
      isDueCol ? isDone : true
    );
    return (
      <div onClick={(e) => e.stopPropagation()} className="min-w-0 w-full flex items-center justify-center md:justify-start">
        <ClickUpDateRangePicker
          dir={dir}
          compact
          startDate={task.startDate}
          dueDate={task.dueDate}
          dueState={isDueCol ? rel.tone : 'none'}
          displayLabel={rel.label}
          disabled={readOnly}
          onChange={({ startDate, dueDate }) =>
            void onPatchTask(task.id, { startDate, dueDate })
          }
          ariaLabel={isDueCol ? (isRtl ? 'تاريخ الاستحقاق' : 'Due date') : isRtl ? 'تاريخ البداية' : 'Start date'}
        />
      </div>
    );
  }

  if (colId === 'deadline') {
    const rel = formatRelativeDueDate(task.deadlineAt?.slice(0, 10), dir, isDone);
    return (
      <div onClick={(e) => e.stopPropagation()} className="min-w-0 w-full">
        {readOnly ? (
          <span
            className={cn(
              'text-[11px] font-medium tabular-nums truncate',
              rel.tone === 'overdue' ? 'text-danger-text font-bold' : 'text-[var(--cu-text-secondary)]'
            )}
          >
            {rel.label || '—'}
          </span>
        ) : (
          <DatePicker
            value={task.deadlineAt ? task.deadlineAt.slice(0, 10) : null}
            onChange={(next) => void onPatchTask(task.id, { deadlineAt: next || undefined })}
            placeholder={isRtl ? '—' : 'Empty'}
            presetContext="schedule"
            ariaLabel={isRtl ? 'الموعد النهائي' : 'Deadline'}
          />
        )}
      </div>
    );
  }

  if (colId === 'priority') {
    return (
      <div onClick={(e) => e.stopPropagation()} className="min-w-0 w-full flex justify-center md:justify-start">
        <WorkCompactSelect
          dir={dir}
          value={task.priority || 'medium'}
          disabled={readOnly}
          onChange={(next) => void onPatchTask(task.id, { priority: next as TaskPriority })}
          options={priorityOptions}
          searchable
          menuWidth={184}
          ariaLabel={isRtl ? 'الأولوية' : 'Priority'}
          className="min-h-11 md:min-h-6 md:h-6 px-1.5 border-0 bg-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
          renderTrigger={() => (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--cu-text-secondary)] truncate">
              <Flag
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: priorityMeta.color, fill: priorityMeta.color }}
              />
              <span className="truncate">{isRtl ? priorityMeta.labelAr : priorityMeta.labelEn}</span>
            </span>
          )}
        />
      </div>
    );
  }

  if (colId === 'tags') {
    return (
      <div onClick={(e) => e.stopPropagation()} className="min-w-0 w-full">
        <WorkTagsPopover
          dir={dir}
          value={task.tags ?? []}
          availableTags={availableTags}
          disabled={readOnly}
          onChange={(nextTags) =>
            void onPatchTask(task.id, { tags: nextTags.length > 0 ? nextTags : undefined })
          }
          placeholder={isRtl ? 'وسوم' : 'Tags'}
          className="min-h-11 md:min-h-6 md:h-6 px-1.5 border-0 bg-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
        />
      </div>
    );
  }

  if (colId === 'estimate') {
    if (editingEstimate && !readOnly) {
      return (
        <Input
          type="number"
          min={0}
          autoFocus
          value={estimateDraft}
          onChange={(e) => setEstimateDraft(e.target.value)}
          onBlur={() => void commitEstimate()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void commitEstimate();
            if (e.key === 'Escape') setEditingEstimate(false);
          }}
          placeholder="min"
          className="h-7 w-20 px-1.5 py-0 rounded-md border-[var(--cu-accent)] bg-[var(--cu-bg-input)] text-[11px] font-mono tabular-nums"
        />
      );
    }
    return (
      <button
        type="button"
        disabled={readOnly}
        onClick={(e) => {
          e.stopPropagation();
          setEstimateDraft(task.estimatedMinutes ? String(task.estimatedMinutes) : '');
          setEditingEstimate(true);
        }}
        className="min-h-11 md:min-h-6 px-1.5 rounded-md inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-[var(--cu-text-secondary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer disabled:cursor-default"
      >
        <Clock className="w-3 h-3 text-[var(--cu-text-muted)] shrink-0" />
        <span>{task.estimatedMinutes ? formatMinutesCompact(task.estimatedMinutes) : '—'}</span>
      </button>
    );
  }

  if (colId === 'tracked') {
    const mins = getTaskTrackedMinutes(task);
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-[var(--cu-text-secondary)] px-1.5">
        <Clock className="w-3 h-3 text-[var(--cu-text-muted)] shrink-0" />
        <span>{mins > 0 ? formatMinutesCompact(mins) : '—'}</span>
      </span>
    );
  }

  if (colId === 'progress') {
    const prog = computeTaskAutoProgress(task);
    return (
      <div className="flex items-center gap-1.5 w-full min-w-0 px-1">
        <div className="flex-1 h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden min-w-[36px]">
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${prog.percent}%`,
              backgroundColor: prog.percent === 100 ? 'var(--cu-status-done)' : 'var(--cu-accent)',
            }}
          />
        </div>
        <span className="text-[10.5px] font-mono tabular-nums text-[var(--cu-text-muted)] w-8 text-end shrink-0">
          {prog.percent}%
        </span>
      </div>
    );
  }

  if (colId === 'subtasksCount') {
    const stats = getSubtaskStats(task);
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-[var(--cu-text-muted)] px-1.5">
        <CheckSquare className="w-3 h-3 shrink-0" />
        <span>{stats.total > 0 ? `${stats.completed}/${stats.total}` : '—'}</span>
      </span>
    );
  }

  if (colId === 'dependencies') {
    const blockedCount = getBlockedByCount(task, taskMap);
    const totalDeps = (task.dependsOnTaskIds ?? []).length;
    if (blockedCount > 0) {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-warning-soft text-warning-text text-[10.5px] font-bold tabular-nums">
          <AlertTriangle className="w-3 h-3 shrink-0" />
          <span>{blockedCount}</span>
        </span>
      );
    }
    return (
      <span className="text-[11px] font-mono tabular-nums text-[var(--cu-text-muted)] px-1.5">
        {totalDeps > 0 ? totalDeps : '—'}
      </span>
    );
  }

  if (colId === 'recurring') {
    if (!task.isRecurring) {
      return <span className="text-[11px] text-[var(--cu-text-muted)] px-1.5">—</span>;
    }
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[10px] font-semibold">
        <Repeat2 className="w-3 h-3 shrink-0" />
        <span>
          {task.recurrenceRule === 'weekly'
            ? isRtl ? 'أسبوعي' : 'weekly'
            : task.recurrenceRule === 'weekdays'
            ? isRtl ? 'أيام العمل' : 'weekdays'
            : isRtl ? 'يومي' : 'daily'}
        </span>
      </span>
    );
  }

  if (colId === 'attachmentsCount') {
    const count = (task.attachments ?? []).length;
    if (count === 0) {
      return <span className="text-[11px] text-[var(--cu-text-muted)] px-1.5">—</span>;
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-[var(--cu-text-secondary)] px-1.5">
        <Paperclip className="w-3 h-3 shrink-0" />
        <span>{count}</span>
      </span>
    );
  }

  // project / location
  if (!showTaskLocations) {
    return <span className="text-[11px] text-[var(--cu-text-muted)] px-1.5">—</span>;
  }
  const project = task.projectId ? projectMap.get(task.projectId) : undefined;
  const wsId = resolveTaskWorkstreamId(task, projectMap);
  const ws = wsId ? workstreamMap.get(wsId) : undefined;
  if (!project && !ws) {
    return <span className="text-[11px] text-[var(--cu-text-muted)] px-1.5">—</span>;
  }
  return (
    <span
      className="max-w-full h-5 px-1.5 rounded-md text-[10.5px] font-semibold inline-flex items-center gap-1 border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] truncate"
      title={project && ws ? `${ws.name} / ${project.title}` : project?.title || ws?.name}
    >
      <span
        className="w-1.5 h-1.5 rounded-full shrink-0"
        style={{ backgroundColor: project?.color || ws?.color || 'var(--cu-accent)' }}
      />
      <span dir="auto" className="truncate">
        {project?.title || ws?.name}
      </span>
    </span>
  );
};

// ============================================================================
// Shared Inline Quick-Add Row with Lightweight Metadata Pills + Cancel / Save
// ============================================================================
interface WorkQuickAddRowProps {
  dir: 'ltr' | 'rtl';
  groupKey: string;
  statusColor?: string;
  assigneeOptions: WorkAssigneeOption[];
  availableTags?: string[];
  onQuickAdd: (payload: QuickAddSubmitPayload) => Promise<void>;
  className?: string;
  compactTrigger?: boolean;
}

export const WorkQuickAddRow: React.FC<WorkQuickAddRowProps> = ({
  dir,
  groupKey,
  statusColor,
  assigneeOptions,
  availableTags = [],
  onQuickAdd,
  className,
  compactTrigger = false,
}) => {
  const isRtl = dir === 'rtl';
  const [isEditing, setIsEditing] = useState(false);
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<TaskPriority | undefined>(undefined);
  const [startDate, setStartDate] = useState<string | undefined>(undefined);
  const [dueDate, setDueDate] = useState<string | undefined>(undefined);
  const [assignedUserId, setAssignedUserId] = useState<string | undefined>(undefined);
  const [tags, setTags] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const priorityOptions = useMemo(() => buildPriorityOptions(dir), [dir]);

  const reset = () => {
    setTitle('');
    setPriority(undefined);
    setStartDate(undefined);
    setDueDate(undefined);
    setAssignedUserId(undefined);
    setTags([]);
    setIsEditing(false);
  };

  const submit = async () => {
    const trimmed = title.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    try {
      await onQuickAdd({
        title: trimmed,
        groupKey,
        priority,
        startDate,
        dueDate,
        assignedUserId,
        tags: tags.length > 0 ? tags : undefined,
      });
      setTitle('');
      requestAnimationFrame(() => inputRef.current?.focus());
    } catch (err) {
      console.error('Quick add failed:', err);
      toast.error(isRtl ? 'تعذر إضافة المهمة' : 'Failed to add task');
    } finally {
      setSaving(false);
    }
  };

  if (!isEditing) {
    return (
      <button
        type="button"
        dir={dir}
        onClick={() => {
          setIsEditing(true);
          requestAnimationFrame(() => inputRef.current?.focus());
        }}
        className={cn(
          'w-full min-h-11 md:min-h-9 px-3 flex items-center gap-2 text-xs font-medium text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] border-b border-[var(--cu-border)] cursor-pointer transition-colors text-start',
          compactTrigger ? 'ps-3' : 'ps-9',
          className
        )}
      >
        <Plus className="w-3.5 h-3.5 shrink-0" />
        <span>{isRtl ? 'إضافة مهمة' : 'Add Task'}</span>
      </button>
    );
  }

  const pMeta = priority ? CLICKUP_PRIORITY_MAP[priority] : null;
  const assigneeMeta = assignedUserId
    ? assigneeOptions.find((o) => o.id === assignedUserId)
    : undefined;

  return (
    <div
      dir={dir}
      className={cn(
        'min-h-11 md:min-h-10 px-2.5 py-1.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 bg-[var(--cu-bg-surface)] border-y border-[var(--cu-accent)]/60',
        className
      )}
    >
      <div className="flex items-center gap-2 flex-1 min-w-[180px]">
        <span
          className="w-3.5 h-3.5 rounded-full border-2 border-dashed shrink-0"
          style={{ borderColor: statusColor || 'var(--cu-accent)' }}
        />
        <input
          ref={inputRef}
          type="text"
          dir={title ? 'auto' : dir}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={isRtl ? 'اكتب اسم المهمة واضغط Enter...' : 'Task Name...'}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void submit();
            } else if (e.key === 'Escape') {
              reset();
            }
          }}
          className={cn(
            'flex-1 min-w-0 min-h-9 md:min-h-7 bg-transparent text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none',
            isRtl ? 'text-right' : 'text-left'
          )}
        />
      </div>

      {/* ClickUp compact icon-only quick actions + Cancel / Save */}
      <div className="flex items-center gap-1 shrink-0">
        <WorkAssigneePopover
          dir={dir}
          mode="single"
          align="end"
          value={assignedUserId}
          options={assigneeOptions}
          onChange={setAssignedUserId}
          className={cn(
            'min-w-9 min-h-9 md:min-w-7 md:min-h-7 px-1 rounded-md border flex items-center justify-center',
            assigneeMeta
              ? 'border-[var(--cu-accent)]/40 bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
              : 'border-transparent hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-[var(--cu-text-muted)]'
          )}
          renderTrigger={() =>
            assigneeMeta ? (
              <span className="text-[10px] font-bold">{assigneeMeta.initials}</span>
            ) : (
              <UserRound className="w-3.5 h-3.5" />
            )
          }
        />

        <ClickUpDateRangePicker
          dir={dir}
          compact
          startDate={startDate}
          dueDate={dueDate}
          displayLabel={dueDate || startDate ? undefined : ''}
          onChange={({ startDate: nextStart, dueDate: nextDue }) => {
            setStartDate(nextStart);
            setDueDate(nextDue);
          }}
          ariaLabel={isRtl ? 'التاريخ' : 'Dates'}
          className="min-w-9 min-h-9 md:min-w-7 md:min-h-7 px-1.5"
        />

        {!dueDate && !startDate && (
          <Calendar className="hidden" />
        )}

        <WorkCompactSelect
          dir={dir}
          value={priority ?? ''}
          onChange={(val) => setPriority(val ? (val as TaskPriority) : undefined)}
          options={priorityOptions}
          searchable={false}
          menuWidth={168}
          ariaLabel={isRtl ? 'الأولوية' : 'Priority'}
          className={cn(
            'min-w-9 min-h-9 md:min-w-7 md:min-h-7 w-auto px-1.5 border rounded-md justify-center',
            pMeta
              ? 'border-[var(--cu-accent)]/40 bg-[var(--cu-accent-soft)]'
              : 'border-transparent bg-transparent hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
          )}
          renderTrigger={() => (
            <Flag
              className="w-3.5 h-3.5"
              style={pMeta ? { color: pMeta.color, fill: pMeta.color } : undefined}
            />
          )}
        />

        <WorkTagsPopover
          dir={dir}
          align="end"
          value={tags}
          availableTags={availableTags}
          onChange={setTags}
          placeholder=""
          ariaLabel={isRtl ? 'الوسوم' : 'Tags'}
          className={cn(
            'min-w-9 min-h-9 md:min-w-7 md:min-h-7 w-auto px-1.5 border rounded-md justify-center',
            tags.length > 0
              ? 'border-[var(--cu-accent)]/40 bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
              : 'border-transparent bg-transparent hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
          )}
        />

        <div className="w-px h-4 bg-[var(--cu-border)] mx-0.5 hidden sm:block" />

        <button
          type="button"
          onClick={reset}
          className="min-h-10 md:min-h-7 md:h-7 px-2.5 rounded-md border border-[var(--cu-border-strong)] text-[11px] font-semibold text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
        >
          {isRtl ? 'إلغاء' : 'Cancel'}
        </button>
        <button
          type="button"
          disabled={!title.trim() || saving}
          onClick={() => void submit()}
          className="min-h-10 md:min-h-7 md:h-7 px-3 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-[11px] font-bold cursor-pointer disabled:opacity-45 whitespace-nowrap"
        >
          {saving ? '...' : isRtl ? 'حفظ ↵' : 'Save ↵'}
        </button>
      </div>
    </div>
  );
};
