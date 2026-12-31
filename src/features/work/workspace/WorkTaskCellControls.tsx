import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { appFeedback } from '../../../shared/ui/appFeedback';
import {
  AlertTriangle,
  Calendar,
  Clock,
  FileText,
  Flag,
  Image as ImageIcon,
  Maximize2,
  Plus,
  Repeat2,
  UserRound,
  X,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import type { LifeProject, LifeTask, TaskPriority, TaskStatus, Workstream } from '../../../types';
import {
  CLICKUP_PRIORITY_MAP,
  CLICKUP_STATUS_MAP,
} from '../design/clickupTokens';
import { normalizeTaskStatus } from '../focus/focusEngine';
import { ClickUpDateRangePicker } from './ClickUpDateRangePicker';
import { WorkAssigneePopover, type WorkAssigneeOption } from './WorkAssigneePopover';
import { buildTaskAssigneePatch, resolveTaskAssignees } from './workAssignees';
import { WorkAttachmentsCellPopover, WorkSubtasksCellPopover } from './WorkCellPopovers';
import { WorkCompactSelect } from './WorkCompactSelect';
import { WorkDurationPicker } from './WorkDurationPicker';
import { WorkTagsPopover } from './WorkTagsPopover';
import {
  buildPriorityOptions,
  buildStatusOptions,
} from './workTaskCellHelpers';
import {
  inferStatusCategory,
  resolveTaskStatusKey,
  type WorkCustomStatus,
  getContrastInkClass,
} from './workStatusConfig';
import { WorkStatusIcon } from './WorkStatusIcon';
import type { WorkColumnId } from './workViewPrefs';
import {
  computeTaskAutoProgress,
  formatRelativeDueDate,
  getBlockedByCount,
  getTaskTrackedMinutes,
  resolveTaskWorkstreamId,
} from './workWorkspaceEngine';
import { formatDurationLabel } from './workDuration';
import {
  deriveQuickTaskFields,
  extractPastedImageFiles,
  handleBulletTextareaKeyDown,
  isStagedImageFile,
  splitMultiLinePaste,
} from './workQuickCapture';

export interface QuickAddSubmitPayload {
  title: string;
  description?: string;
  groupKey: string;
  priority?: TaskPriority;
  dueDate?: string;
  startDate?: string;
  assignedUserId?: string;
  tags?: string[];
  pendingFiles?: File[];
  openInDetails?: boolean;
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
    icon: <WorkStatusIcon category={s.category} color={s.color} size="sm" />,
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
  variant?: 'icon' | 'pill';
  statusList?: WorkCustomStatus[];
  taskStatusOverrides?: Record<string, string>;
  onChangeTaskStatus?: (taskId: string, status: WorkCustomStatus) => Promise<void>;
  onPatchTask: (taskId: string, patch: Partial<LifeTask>, promptWaiting?: boolean) => Promise<void>;
}

export const WorkTaskStatusSquare: React.FC<WorkTaskStatusButtonProps> = ({
  task,
  dir,
  readOnly = false,
  variant = 'icon',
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

  const activeCategory = activeCustom?.category ?? inferStatusCategory(status);
  const activeLabel = activeCustom?.label ?? (dir === 'rtl' ? meta.labelAr : meta.labelEn);

  const renderIcon = (extraClass = '') => (
    <span className={cn('inline-flex items-center justify-center shrink-0 transition-transform hover:scale-110', extraClass)}>
      <WorkStatusIcon category={activeCategory} color={color} size="md" />
    </span>
  );

  const renderPill = () => (
    <span
      className={cn(
        'min-h-6 h-[22px] px-1.5 rounded-sm border border-[var(--cu-border)] bg-[var(--cu-bg-app)] inline-flex items-center gap-1 text-[10.5px] font-semibold text-[var(--cu-text-secondary)] shrink-0 transition-colors',
        !readOnly && 'hover:border-[var(--cu-accent)]/50 hover:text-[var(--cu-text-primary)] cursor-pointer'
      )}
    >
      <WorkStatusIcon category={activeCategory} color={color} size="xs" />
      <span className="truncate max-w-[110px]">{activeLabel}</span>
    </span>
  );

  if (readOnly) {
    return variant === 'pill' ? renderPill() : renderIcon();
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
        className={
          variant === 'pill'
            ? 'w-auto h-auto min-h-0 p-0 bg-transparent hover:bg-transparent border-0 flex items-center justify-center'
            : 'w-7 h-7 md:w-6 md:h-6 p-0 bg-transparent hover:bg-transparent border-0 flex items-center justify-center'
        }
        renderTrigger={() => (variant === 'pill' ? renderPill() : renderIcon('mx-auto'))}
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
  onSelectTask?: (taskId: string) => void;
  onToggleSubtask?: (taskId: string, subtaskId: string) => Promise<void>;
  onAddSubtask?: (taskId: string, title: string) => Promise<void>;
  onCreateExternalAssignee?: (name: string) => WorkAssigneeOption;
  onRemoveExternalAssignee?: (id: string) => void;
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
  onSelectTask,
  onToggleSubtask,
  onAddSubtask,
  onCreateExternalAssignee,
  onRemoveExternalAssignee,
}) => {
  const isRtl = dir === 'rtl';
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
              className={cn('h-5 px-2 rounded-[4px] text-[10.5px] font-bold inline-flex items-center gap-1.5 truncate max-w-full', getContrastInkClass(color))}
              style={{ backgroundColor: color }}
            >
              <WorkStatusIcon
                category={activeCustom?.category ?? inferStatusCategory(status)}
                onSolid
                size="xs"
              />
              <span className="truncate">{label}</span>
            </span>
          )}
        />
      </div>
    );
  }

  if (colId === 'assignee') {
    const lookup = new Map(assigneeOptions.map((o) => [o.id, o]));
    const resolved = resolveTaskAssignees(task, lookup);
    const selectedIds = resolved.map((a) => a.id);
    return (
      <div onClick={(e) => e.stopPropagation()} className="min-w-0 w-full flex justify-center md:justify-start">
        <WorkAssigneePopover
          dir={dir}
          mode="multi"
          triggerVariant="avatars"
          disabled={readOnly}
          selectedIds={selectedIds}
          options={assigneeOptions}
          onCreateExternal={onCreateExternalAssignee}
          onRemoveExternal={onRemoveExternalAssignee}
          onChangeIds={(nextIds) => {
            const nextPeople = nextIds
              .map((id) => {
                const opt = lookup.get(id);
                if (opt) {
                  return {
                    id: opt.id,
                    name: opt.label,
                    avatarUrl: opt.avatarUrl,
                    isExternal: opt.isExternal,
                  };
                }
                const prev = resolved.find((r) => r.id === id);
                return prev ?? null;
              })
              .filter((x): x is NonNullable<typeof x> => Boolean(x));
            void onPatchTask(task.id, buildTaskAssigneePatch(nextPeople));
          }}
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
      <div onClick={(e) => e.stopPropagation()} className="min-w-0 w-full flex items-center justify-center md:justify-start">
        <ClickUpDateRangePicker
          singleDate
          compact
          dir={dir}
          dueDate={task.deadlineAt ? task.deadlineAt.slice(0, 10) : undefined}
          dueState={rel.tone}
          displayLabel={rel.label}
          disabled={readOnly}
          onChange={({ dueDate }) => void onPatchTask(task.id, { deadlineAt: dueDate })}
          placeholder="—"
          ariaLabel={isRtl ? 'الموعد النهائي' : 'Deadline'}
        />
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
    return (
      <div onClick={(e) => e.stopPropagation()} className="min-w-0">
        <WorkDurationPicker
          dir={dir}
          compact
          variant="borderless"
          value={task.estimatedMinutes}
          disabled={readOnly}
          onChange={(mins) => void onPatchTask(task.id, { estimatedMinutes: mins })}
          ariaLabel={isRtl ? 'الوقت المتوقع' : 'Time estimate'}
        />
      </div>
    );
  }

  if (colId === 'tracked') {
    const mins = getTaskTrackedMinutes(task);
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-[var(--cu-text-secondary)] px-1.5">
        <Clock className="w-3 h-3 text-[var(--cu-text-muted)] shrink-0" />
        <span>{mins > 0 ? formatDurationLabel(mins) : '—'}</span>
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
    return (
      <div onClick={(e) => e.stopPropagation()} className="min-w-0">
        <WorkSubtasksCellPopover
          task={task}
          dir={dir}
          readOnly={readOnly}
          onSelectTask={onSelectTask}
          onToggleSubtask={onToggleSubtask}
          onAddSubtask={onAddSubtask}
        />
      </div>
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
    const currentRec = task.isRecurring ? task.recurrenceRule || 'daily' : 'none';
    const recOptions = [
      { value: 'none', label: isRtl ? 'لا يتكرر' : 'None' },
      { value: 'daily', label: isRtl ? 'يومياً' : 'Daily', icon: <Repeat2 className="w-3.5 h-3.5 text-[var(--cu-accent)]" /> },
      { value: 'weekdays', label: isRtl ? 'أيام العمل' : 'Weekdays', icon: <Repeat2 className="w-3.5 h-3.5 text-[var(--cu-accent)]" /> },
      { value: 'weekly', label: isRtl ? 'أسبوعياً' : 'Weekly', icon: <Repeat2 className="w-3.5 h-3.5 text-[var(--cu-accent)]" /> },
    ];
    return (
      <div onClick={(e) => e.stopPropagation()} className="min-w-0 w-full">
        <WorkCompactSelect
          dir={dir}
          value={currentRec}
          disabled={readOnly}
          searchable={false}
          menuWidth={156}
          onChange={(next) => {
            if (next === 'none') {
              void onPatchTask(task.id, { isRecurring: false, recurrenceRule: undefined });
            } else {
              void onPatchTask(task.id, {
                isRecurring: true,
                recurrenceRule: next as 'daily' | 'weekdays' | 'weekly',
              });
            }
          }}
          options={recOptions}
          ariaLabel={isRtl ? 'التكرار' : 'Recurring'}
          className="min-h-11 md:min-h-6 md:h-6 px-1 border-0 bg-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
          renderTrigger={() =>
            currentRec === 'none' ? (
              <span className="text-[11px] text-[var(--cu-text-muted)] px-0.5">—</span>
            ) : (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[10px] font-semibold">
                <Repeat2 className="w-3 h-3 shrink-0" />
                <span>
                  {currentRec === 'weekly'
                    ? isRtl ? 'أسبوعي' : 'weekly'
                    : currentRec === 'weekdays'
                    ? isRtl ? 'أيام العمل' : 'weekdays'
                    : isRtl ? 'يومي' : 'daily'}
                </span>
              </span>
            )
          }
        />
      </div>
    );
  }

  if (colId === 'attachmentsCount') {
    return (
      <div onClick={(e) => e.stopPropagation()} className="min-w-0">
        <WorkAttachmentsCellPopover
          task={task}
          dir={dir}
          onSelectTask={onSelectTask}
        />
      </div>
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
  const [description, setDescription] = useState('');
  const [showDetails, setShowDetails] = useState(false);
  const [priority, setPriority] = useState<TaskPriority | undefined>(undefined);
  const [startDate, setStartDate] = useState<string | undefined>(undefined);
  const [dueDate, setDueDate] = useState<string | undefined>(undefined);
  const [assignedUserId, setAssignedUserId] = useState<string | undefined>(undefined);
  const [tags, setTags] = useState<string[]>([]);
  const [stagedImages, setStagedImages] = useState<
    Array<{ id: string; file: File; previewUrl: string }>
  >([]);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const detailsRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stagedImagesRef = useRef(stagedImages);
  stagedImagesRef.current = stagedImages;
  const priorityOptions = useMemo(() => buildPriorityOptions(dir), [dir]);

  const clearStagedImages = useCallback(() => {
    setStagedImages((prev) => {
      for (const item of prev) URL.revokeObjectURL(item.previewUrl);
      return [];
    });
  }, []);

  useEffect(() => {
    return () => {
      for (const item of stagedImagesRef.current) URL.revokeObjectURL(item.previewUrl);
    };
  }, []);

  const stageImageFiles = useCallback((files: File[]) => {
    const imgs = files.filter((f) => isStagedImageFile(f));
    if (imgs.length === 0) return;
    setStagedImages((prev) => {
      const seen = new Set(prev.map((p) => `${p.file.name}:${p.file.size}:${p.file.lastModified}`));
      const next = [...prev];
      for (const file of imgs) {
        const key = `${file.name}:${file.size}:${file.lastModified}`;
        if (seen.has(key)) continue;
        seen.add(key);
        next.push({
          id: `qaimg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          file,
          previewUrl: URL.createObjectURL(file),
        });
      }
      return next;
    });
  }, []);

  const removeStagedImage = useCallback((id: string) => {
    setStagedImages((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  }, []);

  const handlePasteImages = useCallback(
    (e: React.ClipboardEvent): boolean => {
      const pasted = extractPastedImageFiles(e.clipboardData);
      if (pasted.length === 0) return false;
      e.preventDefault();
      e.stopPropagation();
      stageImageFiles(pasted);
      return true;
    },
    [stageImageFiles]
  );

  const reset = () => {
    setTitle('');
    setDescription('');
    setShowDetails(false);
    setPriority(undefined);
    setStartDate(undefined);
    setDueDate(undefined);
    setAssignedUserId(undefined);
    setTags([]);
    clearStagedImages();
    setIsEditing(false);
  };

  const derivedFields = useMemo(
    () => deriveQuickTaskFields(title, description),
    [title, description]
  );

  const canSubmit = Boolean(derivedFields || stagedImages.length > 0);

  const submit = async (openInDetails = false) => {
    const fields =
      deriveQuickTaskFields(title, description) ??
      (stagedImages.length > 0
        ? { title: isRtl ? 'صورة مرفقة' : 'Attached image', description: undefined }
        : null);
    if (!fields || saving) return;
    const pendingFiles = stagedImages.map((s) => s.file);
    setSaving(true);
    try {
      await onQuickAdd({
        title: fields.title,
        description: fields.description,
        groupKey,
        priority,
        startDate,
        dueDate,
        assignedUserId,
        tags: tags.length > 0 ? tags : undefined,
        ...(pendingFiles.length > 0 ? { pendingFiles } : {}),
        ...(openInDetails ? { openInDetails: true } : {}),
      });
      setTitle('');
      setDescription('');
      setTags([]);
      clearStagedImages();
      if (openInDetails) {
        setShowDetails(false);
        setIsEditing(false);
      } else {
        requestAnimationFrame(() =>
          showDetails ? detailsRef.current?.focus() : inputRef.current?.focus()
        );
      }
    } catch (err) {
      console.error('Quick add failed:', err);
      appFeedback.error(isRtl ? 'تعذر إضافة المهمة' : 'Failed to add task');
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
      onPaste={handlePasteImages}
      className={cn(
        'w-full min-w-0 bg-[var(--cu-bg-surface)] border-y border-[var(--cu-accent)]/55',
        className
      )}
    >
      <div className="min-h-11 md:min-h-10 px-2.5 py-1.5 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-1 min-w-[140px]">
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
            onPaste={(e) => {
              if (handlePasteImages(e)) return;
              const split = splitMultiLinePaste(e.clipboardData.getData('text'));
              if (!split) return;
              e.preventDefault();
              setTitle(split.title);
              setDescription((prev) => (prev ? `${prev}\n${split.description}` : split.description));
              setShowDetails(true);
              requestAnimationFrame(() => detailsRef.current?.focus());
            }}
            placeholder={
              !title && showDetails && derivedFields
                ? isRtl
                  ? `عنوان تلقائي: ${derivedFields.title}`
                  : `Auto title: ${derivedFields.title}`
                : isRtl
                ? 'اسم المهمة (Enter للحفظ · Shift+Enter للتفاصيل)...'
                : 'Task Name (Enter to save · Shift+Enter for details)...'
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                setShowDetails(true);
                requestAnimationFrame(() => detailsRef.current?.focus());
              } else if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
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

        {/* ClickUp compact icon-only quick actions + Details toggle + Cancel / Save */}
        <div className="flex flex-wrap items-center gap-1 shrink-0 max-w-full">
          <button
            type="button"
            aria-pressed={showDetails}
            onClick={() => {
              setShowDetails((prev) => {
                const next = !prev;
                if (next) requestAnimationFrame(() => detailsRef.current?.focus());
                return next;
              });
            }}
            title={isRtl ? 'كتابة التفاصيل أولاً (Shift+Enter)' : 'Add details first (Shift+Enter)'}
            className={cn(
              'min-w-9 min-h-9 md:min-w-7 md:min-h-7 px-1.5 rounded-md border flex items-center justify-center gap-1 text-[10.5px] font-semibold cursor-pointer transition-colors',
              showDetails || description.trim()
                ? 'border-[var(--cu-accent)]/45 bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                : 'border-transparent hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-[var(--cu-text-muted)]'
            )}
          >
            <FileText className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isRtl ? 'تفاصيل' : 'Details'}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = '';
              if (files.length > 0) stageImageFiles(files);
            }}
          />
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => fileInputRef.current?.click()}
            title={isRtl ? 'إرفاق صورة (أو Ctrl+V)' : 'Attach image (or Ctrl+V)'}
            aria-label={isRtl ? 'إرفاق صورة' : 'Attach image'}
            className={cn(
              'min-w-9 min-h-9 md:min-w-7 md:min-h-7 px-1.5 rounded-md border flex items-center justify-center gap-1 text-[10.5px] font-semibold cursor-pointer transition-colors',
              stagedImages.length > 0
                ? 'border-[var(--cu-accent)]/45 bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                : 'border-transparent hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-[var(--cu-text-muted)]'
            )}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            {stagedImages.length > 0 && (
              <span className="tabular-nums">{stagedImages.length}</span>
            )}
          </button>
          <button
            type="button"
            disabled={!canSubmit || saving}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => void submit(true)}
            title={isRtl ? 'حفظ وفتح في نافذة التفاصيل' : 'Save & open in details'}
            aria-label={isRtl ? 'فتح في التفاصيل' : 'Open in details'}
            className="min-w-9 min-h-9 md:min-w-7 md:min-h-7 px-1.5 rounded-md border border-transparent text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] hover:bg-[var(--cu-accent-soft)] disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center cursor-pointer transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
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
          disabled={!canSubmit || saving}
          onClick={() => void submit(false)}
          className="min-h-10 md:min-h-7 md:h-7 px-3 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-[11px] font-bold cursor-pointer disabled:opacity-45 whitespace-nowrap"
        >
          {saving ? '...' : isRtl ? 'حفظ ↵' : 'Save ↵'}
        </button>
      </div>
      </div>

      {stagedImages.length > 0 && (
        <div className="px-2.5 pb-2 ps-8 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {stagedImages.map((img) => (
            <div
              key={img.id}
              className="relative w-14 h-12 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-app)] overflow-hidden shrink-0"
            >
              <img
                src={img.previewUrl}
                alt={img.file.name}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => removeStagedImage(img.id)}
                aria-label={isRtl ? 'إزالة الصورة' : 'Remove image'}
                className="absolute top-0.5 end-0.5 w-4 h-4 rounded-full bg-black/70 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {showDetails && (
        <div className="px-2.5 pb-2 ps-8">
          <textarea
            ref={detailsRef}
            dir="auto"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onPaste={handlePasteImages}
            onKeyDown={(e) => {
              if (handleBulletTextareaKeyDown(e, description, setDescription)) return;
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                void submit(false);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                if (!description.trim() && !title.trim() && stagedImages.length === 0) reset();
                else setShowDetails(false);
              }
            }}
            placeholder={
              isRtl
                ? 'اكتب التفاصيل مباشرة هنا... (العنوان اختياري · Ctrl+V للصور · Ctrl+Enter للحفظ)'
                : 'Write details directly here... (title optional · Ctrl+V for images · Ctrl+Enter to save)'
            }
            className="w-full p-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs leading-relaxed text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)] resize-y min-h-[68px]"
          />
        </div>
      )}
    </div>
  );
};
