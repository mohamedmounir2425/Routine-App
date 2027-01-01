import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCorners,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlignLeft,
  AlertTriangle,
  Calendar,
  Check,
  CheckSquare,
  Clock,
  CornerDownLeft,
  CornerDownRight,
  FileText,
  Flag,
  GripVertical,
  Hourglass,
  Image as ImageIcon,
  Maximize2,
  MoreHorizontal,
  PanelLeftClose,
  PanelRightClose,
  Paperclip,
  Pause,
  Play,
  Plus,
  Sun,
  Tag,
  UserRound,
  X,
} from 'lucide-react';
import {
  getAttachmentSignedUrl,
  getCachedAttachmentSignedUrl,
  isImageMimeType,
} from '../../../db/taskAttachmentStorage';
import { appFeedback } from '../../../shared/ui/appFeedback';
import { downloadTaskAttachment } from './workAttachmentDownload';
import { WorkImageLightbox, type LightboxImageItem } from './WorkImageLightbox';
import { ClickUpDateRangePicker } from './ClickUpDateRangePicker';
import { WorkAssigneePopover, type WorkAssigneeOption } from './WorkAssigneePopover';
import { WorkCompactSelect } from './WorkCompactSelect';
import { WorkTagsPopover } from './WorkTagsPopover';
import { Input } from '../../../components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { cn } from '../../../lib/utils';
import type { LifeProject, LifeTask, TaskPriority, Workstream } from '../../../types';
import { WorkLiveElapsedTimer } from './WorkLiveElapsedTimer';
import {
  CLICKUP_PRIORITIES,
  CLICKUP_PRIORITY_MAP,
  formatCurrencyCompact,
  formatMinutesCompact,
  getTaskDueState,
} from '../design/clickupTokens';
import { normalizeTaskStatus } from '../focus/focusEngine';
import {
  STATUS_COLOR_PALETTE,
  inferStatusCategory,
  isLightStatusColor,
  type WorkStatusCategory,
} from './workStatusConfig';
import { WorkStatusIcon } from './WorkStatusIcon';
import { WorkCustomFieldBadges } from './WorkCustomFieldBadges';
import {
  deriveQuickTaskFields,
  extractPastedImageFiles,
  handleBulletTextareaKeyDown,
  isStagedImageFile,
  splitMultiLinePaste,
} from './workQuickCapture';
import {
  buildProjectMap,
  buildWorkstreamMap,
  formatBoardDateRange,
  getBlockedByCount,
  getChecklistStats,
  getSubtaskStats,
  getTaskTrackedMinutes,
  resolveTaskWorkstreamId,
  type WorkBoardCardFields,
  type WorkBoardGroupBy,
  type WorkTaskGroup,
} from './workWorkspaceEngine';

const COLLAPSED_COLS_KEY = 'work_clickup_collapsed_cols_v1';

function loadCollapsedCols(): Set<string> {
  try {
    const raw = localStorage.getItem(COLLAPSED_COLS_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((item): item is string => typeof item === 'string'));
    }
  } catch {
    // ignore
  }
  return new Set();
}

function saveCollapsedCols(cols: Set<string>): void {
  try {
    localStorage.setItem(COLLAPSED_COLS_KEY, JSON.stringify([...cols]));
  } catch {
    // ignore
  }
}

export interface BoardQuickAddPayload {
  title: string;
  description?: string;
  columnKey: string;
  priority?: TaskPriority;
  startDate?: string;
  dueDate?: string;
  assignedUserId?: string;
  tags?: string[];
  pendingFiles?: File[];
  openInDetails?: boolean;
}

interface WorkKanbanViewProps {
  dir?: 'ltr' | 'rtl';
  groups: WorkTaskGroup[];
  allTasks: LifeTask[];
  groupBy: WorkBoardGroupBy;
  projects: LifeProject[];
  workstreams: Workstream[];
  assigneeOptions?: WorkAssigneeOption[];
  availableTags?: string[];
  cardFields: WorkBoardCardFields;
  defaultExpandSubtasks?: boolean;
  focusedTaskId: string | null;
  recentlyUpdatedTaskId?: string | null;
  activeFocusStartedAt?: string | null;
  elapsedSeconds?: number;
  onSelectTask: (taskId: string) => void;
  onMoveTask: (taskId: string, targetColumnKey: string, targetIndex: number) => Promise<void>;
  onQuickAdd: (payload: BoardQuickAddPayload) => Promise<void>;
  onPatchTask: (taskId: string, patch: Partial<LifeTask>, promptWaiting?: boolean) => Promise<void>;
  onDuplicateTask: (taskId: string) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onToggleSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  onToggleFocus: (taskId: string) => Promise<void>;
  onOpenTaskMenu?: (task: LifeTask, position: { x: number; y: number }) => void;
  dailyPlanTaskIds?: Set<string>;
  onToggleDailyPlan?: (taskId: string) => void;
  renamingTaskId?: string | null;
  onCommitRename?: (taskId: string, nextTitle: string) => Promise<void>;
  onCancelRename?: () => void;
  onAddGroup: () => void;
  onQuickCreateStatus?: (payload: {
    label: string;
    color: string;
    category: WorkStatusCategory;
  }) => void;
  onSwitchGroupBy: (next: WorkBoardGroupBy) => void;
  readOnly?: boolean;
}

const StatusPillIcon: React.FC<{ category: WorkStatusCategory }> = ({ category }) => (
  <WorkStatusIcon category={category} onSolid size="xs" />
);

interface CardContentProps {
  dir: 'ltr' | 'rtl';
  task: LifeTask;
  projects: LifeProject[];
  project?: LifeProject;
  workstream?: Workstream;
  assigneeOptions: WorkAssigneeOption[];
  availableTags: string[];
  blockedCount: number;
  cardFields: WorkBoardCardFields;
  defaultExpandSubtasks: boolean;
  isFocused: boolean;
  isRecentlyUpdated?: boolean;
  activeFocusStartedAt?: string | null;
  elapsedSeconds?: number;
  onSelectTask: (taskId: string) => void;
  onPatchTask: (taskId: string, patch: Partial<LifeTask>, promptWaiting?: boolean) => Promise<void>;
  onDuplicateTask: (taskId: string) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onToggleSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  onToggleFocus: (taskId: string) => Promise<void>;
  onOpenTaskMenu?: (task: LifeTask, position: { x: number; y: number }) => void;
  isInDailyPlan?: boolean;
  onToggleDailyPlan?: (taskId: string) => void;
  isRenaming?: boolean;
  onCommitRename?: (taskId: string, nextTitle: string) => Promise<void>;
  onCancelRename?: () => void;
  isOverlay?: boolean;
  isMobile?: boolean;
  isPriorityCover?: boolean;
  onPreviewCover?: (task: LifeTask, initialUrl: string) => void;
  dragHandleListeners?: ReturnType<typeof useSortable>['listeners'];
  dragHandleAttributes?: ReturnType<typeof useSortable>['attributes'];
}

const KanbanCardBody: React.FC<CardContentProps> = React.memo(({
  dir,
  task,
  project,
  workstream,
  assigneeOptions,
  availableTags,
  blockedCount,
  cardFields,
  defaultExpandSubtasks,
  isFocused,
  isRecentlyUpdated = false,
  activeFocusStartedAt = null,
  elapsedSeconds = 0,
  onSelectTask,
  onPatchTask,
  onToggleSubtask,
  onToggleFocus,
  onOpenTaskMenu,
  isInDailyPlan = false,
  onToggleDailyPlan,
  isRenaming = false,
  onCommitRename,
  onCancelRename,
  isOverlay = false,
  isMobile = false,
  isPriorityCover = false,
  onPreviewCover,
  dragHandleListeners,
  dragHandleAttributes,
}) => {
  const isRtl = dir === 'rtl';
  const imageAttachments = useMemo(
    () => (task.attachments ?? []).filter((a) => isImageMimeType(a.mimeType)),
    [task.attachments]
  );

  const coverAttachment = useMemo(() => {
    return imageAttachments.find((a) => a.isCover) ?? null;
  }, [imageAttachments]);

  const [subtasksExpanded, setSubtasksExpanded] = useState(defaultExpandSubtasks);
  const [priorityOpen, setPriorityOpen] = useState(false);
  const [coverUrl, setCoverUrl] = useState<string | null>(() =>
    cardFields.showCover && coverAttachment
      ? getCachedAttachmentSignedUrl(coverAttachment.storagePath)
      : null
  );
  const [renameDraft, setRenameDraft] = useState(task.title);

  useEffect(() => {
    if (isRenaming) setRenameDraft(task.title);
  }, [isRenaming, task.title]);

  useEffect(() => {
    setSubtasksExpanded(defaultExpandSubtasks);
  }, [defaultExpandSubtasks]);

  useEffect(() => {
    if (!cardFields.showCover || !coverAttachment) {
      setCoverUrl(null);
      return;
    }
    const syncUrl = getCachedAttachmentSignedUrl(coverAttachment.storagePath);
    if (syncUrl) {
      setCoverUrl(syncUrl);
      return;
    }
    let cancelled = false;
    void getAttachmentSignedUrl(coverAttachment.storagePath).then((url) => {
      if (!cancelled) setCoverUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [cardFields.showCover, coverAttachment]);

  const status = normalizeTaskStatus(task);
  const isDone = status === 'DONE';
  const priorityMeta = CLICKUP_PRIORITY_MAP[task.priority || 'medium'];
  const dueState = getTaskDueState(task.dueDate, isDone);
  const dateRangeLabel = formatBoardDateRange(task.startDate, task.dueDate);
  const subStats = getSubtaskStats(task);
  const clStats = getChecklistStats(task);
  const attachmentCount = (task.attachments ?? []).length;
  const trackedMins = getTaskTrackedMinutes(task);
  const tags = task.tags ?? [];

  const assignee = task.assignedUserId
    ? assigneeOptions.find((a) => a.id === task.assignedUserId)
    : undefined;

  const hasDescription = Boolean(task.description?.trim());
  const showAnyIndicatorRow =
    hasDescription ||
    blockedCount > 0 ||
    clStats.total > 0 ||
    attachmentCount > 0 ||
    (status === 'WAITING' && Boolean(task.waitingContext?.waitingOn));

  const showAnyFooter =
    cardFields.showDates ||
    cardFields.showPriority ||
    assigneeOptions.length > 0 ||
    cardFields.showTags ||
    cardFields.showTime;

  return (
    <div
      onContextMenu={(e) => {
        if (isOverlay || isMobile || !onOpenTaskMenu) return;
        e.preventDefault();
        e.stopPropagation();
        onOpenTaskMenu(task, { x: e.clientX, y: e.clientY });
      }}
      className={`group/card relative rounded-[var(--cu-radius-md)] border transition-[border-color,box-shadow,background-color] duration-150 overflow-hidden ${
        isOverlay
          ? 'border-[var(--cu-accent)] bg-[var(--cu-bg-elevated)] shadow-lg rotate-[1.2deg] cursor-grabbing'
          : isRecentlyUpdated
          ? 'border-[var(--cu-accent)] ring-2 ring-[var(--cu-accent)]/40 bg-[var(--cu-bg-surface)] shadow-[var(--cu-shadow-card-hover)]'
          : isFocused
          ? 'border-rose-500/45 bg-rose-50/35 dark:bg-rose-500/[0.06] shadow-[var(--cu-shadow-card)]'
          : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:border-[var(--cu-border-strong)] shadow-[var(--cu-shadow-card)] hover:shadow-[var(--cu-shadow-card-hover)]'
      }`}
    >
      {/* Cover Image Banner (reserved height prevents CLS before signed URL resolves) */}
      {cardFields.showCover && coverAttachment && (
        <div
          role={isOverlay || !coverUrl ? undefined : 'button'}
          tabIndex={isOverlay || !coverUrl ? undefined : 0}
          aria-label={isRtl ? 'معاينة صورة الغلاف' : 'Preview cover image'}
          onPointerDown={(e) => {
            if (!isOverlay) e.stopPropagation();
          }}
          onClick={(e) => {
            if (isOverlay || !onPreviewCover || !coverUrl) return;
            e.stopPropagation();
            onPreviewCover(task, coverUrl);
          }}
          onKeyDown={(e) => {
            if (isOverlay || !onPreviewCover || !coverUrl) return;
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              onPreviewCover(task, coverUrl);
            }
          }}
          className={`group/cover relative w-full h-28 bg-[var(--cu-bg-app)] overflow-hidden ${
            isOverlay || !coverUrl ? '' : 'cursor-pointer'
          }`}
        >
          {coverUrl ? (
            <img
              src={coverUrl}
              alt={coverAttachment.name || task.title}
              draggable={false}
              loading={isPriorityCover ? 'eager' : 'lazy'}
              fetchPriority={isPriorityCover ? 'high' : 'auto'}
              decoding="async"
              className="w-full h-full object-cover transition-transform duration-200 group-hover/cover:scale-[1.03]"
            />
          ) : (
            <div className="w-full h-full animate-pulse bg-[var(--cu-bg-surface-hover)]/60" aria-hidden="true" />
          )}
          {imageAttachments.length > 1 && (
            <span className="absolute bottom-1.5 end-1.5 px-1.5 py-0.5 rounded-md bg-black/65 text-white text-[10px] font-semibold inline-flex items-center gap-1 tabular-nums backdrop-blur-[2px]">
              <ImageIcon className="w-3 h-3" strokeWidth={1.75} />
              <span>{imageAttachments.length}</span>
            </span>
          )}
        </div>
      )}

      <div className="p-2.5 space-y-1.5 relative">
      {/* Quick Actions (✓ + ⋯ — always visible on mobile touch, hover on desktop) */}
      {!isOverlay && (
        <div
          className="absolute top-2 end-2 flex items-center gap-0.5 opacity-100 md:opacity-0 md:group-hover/card:opacity-100 focus-within:opacity-100 transition-opacity bg-[var(--cu-bg-surface)]/95 rounded-lg p-0.5 border border-[var(--cu-border)] shadow-xs z-[2]"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          {onToggleDailyPlan && (
            <button
              type="button"
              onClick={() => onToggleDailyPlan(task.id)}
              className={`w-6 h-6 rounded-md flex items-center justify-center cursor-pointer transition-colors ${
                isInDailyPlan
                  ? 'bg-amber-500/20 text-amber-500'
                  : 'text-[var(--cu-text-muted)] hover:bg-amber-500/12 hover:text-amber-500'
              }`}
              title={
                isInDailyPlan
                  ? isRtl ? 'إزالة من قائمة اليوم' : "Remove from Today's List"
                  : isRtl ? 'إضافة لقائمة اليوم' : "Add to Today's List"
              }
              aria-label={
                isInDailyPlan
                  ? isRtl ? 'إزالة من قائمة اليوم' : "Remove from Today's List"
                  : isRtl ? 'إضافة لقائمة اليوم' : "Add to Today's List"
              }
            >
              <Sun className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              void onPatchTask(task.id, {
                status: isDone ? 'TODO' : 'DONE',
                isCompleted: !isDone,
                completedAt: isDone ? undefined : new Date().toISOString(),
              })
            }
            className={`w-6 h-6 rounded-md flex items-center justify-center cursor-pointer transition-colors ${
              isDone
                ? 'bg-[var(--cu-status-done)] text-white'
                : 'text-[var(--cu-text-muted)] hover:bg-[var(--cu-status-done-soft)] hover:text-[var(--cu-status-done)]'
            }`}
            title={isDone ? 'إعادة فتح المهمة' : 'إتمام سريع'}
            aria-label={isDone ? 'إعادة فتح المهمة' : 'إتمام سريع'}
          >
            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              const rect = e.currentTarget.getBoundingClientRect();
              onOpenTaskMenu?.(task, { x: rect.left, y: rect.bottom + 4 });
            }}
            className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:bg-[var(--cu-bg-surface-hover)] hover:text-[var(--cu-text-primary)] cursor-pointer transition-colors"
            title={isRtl ? 'خيارات المهمة' : 'Task options'}
            aria-label={isRtl ? 'خيارات المهمة' : 'Task options'}
          >
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Subtle Context Breadcrumb */}
      {(isInDailyPlan || (cardFields.showContext && (workstream || project))) && (
        <div className="flex items-center gap-1 text-[10px] text-[var(--cu-text-muted)] truncate pe-16">
          {isInDailyPlan && (
            <span
              className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold shrink-0"
              title={isRtl ? 'في قائمة اليوم' : "In Today's List"}
            >
              <Sun className="w-2.5 h-2.5" />
              <span>{isRtl ? 'اليوم' : 'Today'}</span>
            </span>
          )}
          {cardFields.showContext && (workstream || project) && (
            <>
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: project?.color || workstream?.color || '#7b68ee' }}
              />
              <span dir="auto" className="truncate">
                {workstream && project
                  ? `${workstream.name} • ${project.title}`
                  : project?.title || workstream?.name}
              </span>
            </>
          )}
        </div>
      )}

      {/* Title — inline rename when renamingTaskId matches; otherwise click opens details */}
      {isRenaming && !isOverlay ? (
        <input
          type="text"
          dir="auto"
          autoFocus
          value={renameDraft}
          onChange={(e) => setRenameDraft(e.target.value)}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          onBlur={() => {
            const trimmed = renameDraft.trim();
            if (trimmed && trimmed !== task.title) void onCommitRename?.(task.id, trimmed);
            else onCancelRename?.();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              const trimmed = renameDraft.trim();
              if (trimmed && trimmed !== task.title) void onCommitRename?.(task.id, trimmed);
              else onCancelRename?.();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              onCancelRename?.();
            }
          }}
          className="w-full h-7 px-1.5 rounded-[var(--cu-radius-xs)] border border-[var(--cu-accent)] bg-[var(--cu-bg-input)] text-[12.5px] font-bold text-[var(--cu-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--cu-accent)]/25"
        />
      ) : (
        <div className="flex items-start gap-1">
          {!isOverlay && isMobile && (
            <button
              type="button"
              {...dragHandleAttributes}
              {...dragHandleListeners}
              onClick={(e) => e.stopPropagation()}
              aria-label={isRtl ? 'اسحب لتحريك المهمة' : 'Drag task'}
              className="md:hidden -ms-1 mt-0.5 w-6 h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] active:text-[var(--cu-accent)] active:bg-[var(--cu-accent-soft)] touch-none cursor-grab active:cursor-grabbing shrink-0"
            >
              <GripVertical className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectTask(task.id);
            }}
            className={`flex-1 min-w-0 flex items-center justify-start text-start text-[12.5px] font-bold leading-snug cursor-pointer hover:text-[var(--cu-accent)] transition-colors ${
              !cardFields.showContext ? 'pe-12' : ''
            } ${isDone ? 'line-through text-[var(--cu-text-muted)]' : 'text-[var(--cu-text-primary)]'}`}
          >
            <span dir="auto" className="line-clamp-3 break-words">
              {task.title}
            </span>
          </button>
        </div>
      )}

      {/* Subtle Indicator Row: Description / Blocked / Checklist / Attachments / Waiting */}
      {showAnyIndicatorRow && (
        <div className="flex items-center gap-1.5 flex-wrap">
          {hasDescription && (
            <span
              className="h-5 px-1 rounded-[var(--cu-radius-xs)] text-[var(--cu-text-muted)] inline-flex items-center"
              title={isRtl ? 'تحتوي على وصف' : 'Has description'}
            >
              <AlignLeft className="w-3 h-3" strokeWidth={1.75} />
            </span>
          )}
          {blockedCount > 0 && (
            <span
              className="h-5 px-1.5 rounded-[var(--cu-radius-xs)] bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-[10.5px] font-bold inline-flex items-center gap-1 tabular-nums"
              title={isRtl ? `محجوبة بواسطة ${blockedCount} مهام غير مكتملة` : `Blocked by ${blockedCount} open task(s)`}
            >
              <AlertTriangle className="w-3 h-3 shrink-0" />
              <span>{blockedCount}</span>
            </span>
          )}
          {clStats.total > 0 && (
            <span
              className={`h-5 px-1.5 rounded-[var(--cu-radius-xs)] border inline-flex items-center gap-1 text-[10.5px] font-semibold tabular-nums ${
                clStats.open === 0
                  ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                  : 'bg-black/[0.03] dark:bg-white/[0.05] border-[var(--cu-border)] text-[var(--cu-text-muted)]'
              }`}
              title="Checklist items"
            >
              <CheckSquare className="w-3 h-3" strokeWidth={1.75} />
              <span>
                {clStats.completed}/{clStats.total}
              </span>
            </span>
          )}
          {attachmentCount > 0 && (
            <span
              className="h-5 px-1.5 rounded-[var(--cu-radius-xs)] bg-black/[0.03] dark:bg-white/[0.05] border border-[var(--cu-border)] text-[var(--cu-text-muted)] inline-flex items-center gap-1 text-[10.5px] font-semibold tabular-nums"
              title="Attachments"
            >
              <Paperclip className="w-3 h-3" strokeWidth={1.75} />
              <span>{attachmentCount}</span>
            </span>
          )}
          {status === 'WAITING' && task.waitingContext?.waitingOn && (
            <span className="h-5 px-1.5 rounded-[var(--cu-radius-xs)] bg-[var(--cu-status-waiting-soft)] text-[var(--cu-status-waiting)] text-[10px] font-semibold flex items-center gap-1 truncate max-w-full">
              <Hourglass className="w-2.5 h-2.5 shrink-0" />
              <span dir="auto" className="truncate">بانتظار: {task.waitingContext.waitingOn}</span>
            </span>
          )}
        </div>
      )}

      {/* Single Unified ClickUp Bordered Icon Row (square when empty, expands cleanly with value) */}
      {showAnyFooter && (
        <div
          className="flex items-center flex-wrap gap-1.5 pt-0.5"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {/* Assignee */}
          {assigneeOptions.length > 0 &&
            (isOverlay ? (
              assignee ? (
                <span
                  data-preserve-white
                  className="w-[22px] h-[22px] rounded-full bg-[#4e5669] text-white text-[9.5px] font-bold flex items-center justify-center shrink-0"
                >
                  {assignee.initials}
                </span>
              ) : (
                <span className="w-[26px] h-[26px] rounded-[var(--cu-radius-sm)] border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-muted)] flex items-center justify-center shrink-0">
                  <UserRound className="w-3.5 h-3.5" strokeWidth={1.75} />
                </span>
              )
            ) : (
              <WorkAssigneePopover
                dir={dir}
                mode="single"
                value={task.assignedUserId}
                options={assigneeOptions}
                onChange={(nextUserId) => void onPatchTask(task.id, { assignedUserId: nextUserId })}
                ariaLabel={isRtl ? 'المسؤول' : 'Assignee'}
                renderTrigger={() =>
                  assignee ? (
                    <span
                      data-preserve-white
                      className="w-[26px] h-[26px] rounded-full bg-[#4e5669] hover:ring-2 hover:ring-[var(--cu-accent)]/30 text-white text-[10px] font-bold flex items-center justify-center shrink-0 cursor-pointer transition-all"
                      title={assignee.label}
                    >
                      {assignee.initials}
                    </span>
                  ) : (
                    <span
                      className="w-[26px] h-[26px] rounded-[var(--cu-radius-sm)] border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] hover:border-[var(--cu-border-strong)] text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                      title={isRtl ? 'تعيين مسؤول' : 'Add assignee'}
                    >
                      <UserRound className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </span>
                  )
                }
              />
            ))}

          {/* Dates (bordered square when empty, bordered pill with icon + formatted date when filled) */}
          {cardFields.showDates &&
            (isOverlay ? (
              <span
                className={`h-[26px] rounded-[var(--cu-radius-sm)] border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] inline-flex items-center justify-center gap-1 text-[11px] font-medium shrink-0 ${
                  dateRangeLabel ? 'px-1.5' : 'w-[26px]'
                } ${
                  dueState === 'overdue'
                    ? 'text-red-600 dark:text-red-400'
                    : dueState === 'today'
                    ? 'text-amber-600 dark:text-amber-400'
                    : dateRangeLabel
                    ? 'text-[var(--cu-text-primary)]'
                    : 'text-[var(--cu-text-muted)]'
                }`}
              >
                <Calendar className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                {dateRangeLabel && <span className="truncate">{dateRangeLabel}</span>}
              </span>
            ) : (
              <ClickUpDateRangePicker
                compact
                startDate={task.startDate}
                dueDate={task.dueDate}
                dueState={dueState}
                displayLabel={dateRangeLabel || undefined}
                className={`min-h-[26px] md:min-h-[26px] md:h-[26px] rounded-[var(--cu-radius-sm)] border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] hover:border-[var(--cu-border-strong)] transition-colors ${
                  dateRangeLabel ? 'px-1.5 text-[11px]' : 'w-[26px] px-0 justify-center'
                }`}
                onChange={({ startDate, dueDate }) =>
                  void onPatchTask(task.id, { startDate, dueDate })
                }
                ariaLabel="Dates"
              />
            ))}

          {/* Priority (square icon when default medium, expands with label for high/low) */}
          {cardFields.showPriority && (() => {
            const hasExplicitPriority = task.priority === 'high' || task.priority === 'low';
            const triggerContent = (
              <span
                className={`h-[26px] rounded-[var(--cu-radius-sm)] border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] hover:border-[var(--cu-border-strong)] inline-flex items-center justify-center gap-1 text-[11px] font-semibold shrink-0 transition-colors ${
                  hasExplicitPriority ? 'px-1.5 text-[var(--cu-text-primary)]' : 'w-[26px] text-[var(--cu-text-muted)]'
                }`}
              >
                <Flag
                  className="w-3.5 h-3.5 shrink-0"
                  strokeWidth={1.75}
                  style={
                    hasExplicitPriority
                      ? { color: priorityMeta.color, fill: priorityMeta.color }
                      : undefined
                  }
                />
                {hasExplicitPriority && (
                  <span>{isRtl ? priorityMeta.labelAr : priorityMeta.labelEn}</span>
                )}
              </span>
            );

            if (isOverlay) return triggerContent;

            if (!priorityOpen) {
              return (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPriorityOpen(true);
                  }}
                  className="cursor-pointer shrink-0 inline-flex"
                  title={`${isRtl ? 'الأولوية' : 'Priority'}: ${isRtl ? priorityMeta.labelAr : priorityMeta.labelEn}`}
                >
                  {triggerContent}
                </button>
              );
            }

            return (
              <Popover open onOpenChange={setPriorityOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    onClick={(e) => e.stopPropagation()}
                    className="cursor-pointer shrink-0 inline-flex"
                    title={`${isRtl ? 'الأولوية' : 'Priority'}: ${isRtl ? priorityMeta.labelAr : priorityMeta.labelEn}`}
                  >
                    {triggerContent}
                  </button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-36 p-1 space-y-0.5">
                  {CLICKUP_PRIORITIES.map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => {
                        setPriorityOpen(false);
                        void onPatchTask(task.id, { priority: p.key });
                      }}
                      className="w-full h-7 px-2 rounded-[var(--cu-radius-sm)] flex items-center gap-2 text-[11px] font-bold text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer text-start"
                    >
                      <Flag
                        className="w-3 h-3 shrink-0"
                        style={{ color: p.color, fill: p.color }}
                      />
                      <span className="flex-1">{isRtl ? p.labelAr : p.labelEn}</span>
                      {task.priority === p.key && <Check className="w-3 h-3 opacity-70" />}
                    </button>
                  ))}
                </PopoverContent>
              </Popover>
            );
          })()}

          {/* Tags (single bordered square when empty, expands with tag chips inside same bordered box when filled) */}
          {cardFields.showTags &&
            (isOverlay ? (
              tags.length > 0 ? (
                <span className="h-[26px] px-1.5 rounded-[var(--cu-radius-sm)] border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] inline-flex items-center gap-1 max-w-full">
                  <Tag className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" strokeWidth={1.75} />
                  {tags.slice(0, 2).map((tag) => (
                    <span
                      key={tag}
                      dir="auto"
                      className="h-[18px] px-1.5 rounded-[var(--cu-radius-xs)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[10.5px] font-semibold inline-flex items-center truncate max-w-[80px]"
                    >
                      {tag}
                    </span>
                  ))}
                  {tags.length > 2 && (
                    <span className="text-[10px] font-mono text-[var(--cu-text-muted)]">
                      +{tags.length - 2}
                    </span>
                  )}
                </span>
              ) : (
                <span className="w-[26px] h-[26px] rounded-[var(--cu-radius-sm)] border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-muted)] inline-flex items-center justify-center shrink-0">
                  <Tag className="w-3.5 h-3.5" strokeWidth={1.75} />
                </span>
              )
            ) : (
              <WorkTagsPopover
                dir={dir}
                value={tags}
                availableTags={availableTags}
                onChange={(nextTags) => void onPatchTask(task.id, { tags: nextTags })}
                ariaLabel="Tags"
                renderTrigger={() =>
                  tags.length === 0 ? (
                    <span
                      className="w-[26px] h-[26px] rounded-[var(--cu-radius-sm)] border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] hover:border-[var(--cu-border-strong)] text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] inline-flex items-center justify-center shrink-0 transition-colors"
                      title={isRtl ? 'إضافة وسوم' : 'Add tags'}
                    >
                      <Tag className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </span>
                  ) : (
                    <span className="h-[26px] px-1.5 rounded-[var(--cu-radius-sm)] border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] hover:border-[var(--cu-border-strong)] inline-flex items-center gap-1 max-w-full transition-colors">
                      <Tag className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" strokeWidth={1.75} />
                      {tags.slice(0, 2).map((tag) => (
                        <span
                          key={tag}
                          dir="auto"
                          className="h-[18px] px-1.5 rounded-[var(--cu-radius-xs)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[10.5px] font-semibold inline-flex items-center truncate max-w-[84px]"
                        >
                          {tag}
                        </span>
                      ))}
                      {tags.length > 2 && (
                        <span className="text-[10px] font-mono text-[var(--cu-text-muted)]">
                          +{tags.length - 2}
                        </span>
                      )}
                    </span>
                  )
                }
              />
            ))}

          {/* Track Time / Focus Timer (same height & crisp border in the same unified row) */}
          {cardFields.showTime && !isOverlay && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void onToggleFocus(task.id);
              }}
              className={`h-[26px] border inline-flex items-center justify-center gap-1.5 text-[11px] font-mono font-extrabold tracking-tight shrink-0 cursor-pointer transition-all ${
                isFocused
                  ? 'ps-2 pe-1 rounded-full bg-rose-50 dark:bg-rose-500/15 border-rose-500/45 text-rose-600 dark:text-rose-300 shadow-[0_0_0_2px_rgba(244,63,94,0.1)] hover:bg-rose-100/80 dark:hover:bg-rose-500/25'
                  : trackedMins > 0 || task.estimatedMinutes
                  ? 'px-1.5 rounded-[var(--cu-radius-sm)] bg-[var(--cu-bg-surface)] border-[var(--cu-border)] text-[var(--cu-text-muted)] hover:text-[var(--cu-status-done)] hover:border-[var(--cu-status-done)]/40 hover:bg-[var(--cu-bg-surface-hover)] text-[10.5px] font-semibold'
                  : 'w-[26px] rounded-[var(--cu-radius-sm)] bg-[var(--cu-bg-surface)] border-[var(--cu-border)] text-[var(--cu-text-muted)] hover:text-[var(--cu-status-done)] hover:border-[var(--cu-status-done)]/40 hover:bg-[var(--cu-bg-surface-hover)]'
              }`}
              title={isFocused ? 'إيقاف جلسة التركيز' : 'بدء جلسة تركيز'}
            >
              {isFocused ? (
                <>
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500" />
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
                <>
                  <Play className="w-3 h-3 shrink-0" />
                  {(trackedMins > 0 || task.estimatedMinutes) && (
                    <span className="inline-flex items-center gap-0.5">
                      <Clock className="w-2.5 h-2.5 opacity-70" />
                      {formatMinutesCompact(trackedMins)}
                      {task.estimatedMinutes ? `/${formatMinutesCompact(task.estimatedMinutes)}` : ''}
                    </span>
                  )}
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* Custom Field Badges (money, live fx formulas, dropdown, checked, phone/link) */}
      {project?.customFields && project.customFields.length > 0 && (
        <WorkCustomFieldBadges
          task={task}
          fields={project.customFields}
          dir={dir}
          maxVisible={3}
          compact
        />
      )}

      {/* Expandable Inline Subtasks */}
      {cardFields.showSubtasks && subStats.total > 0 && (
        <div
          className="pt-1.5 border-t border-[var(--cu-border)]/70 space-y-1.5"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setSubtasksExpanded((prev) => !prev);
            }}
            className="w-full flex items-center justify-between gap-2 text-[10.5px] font-semibold text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-pointer transition-colors"
          >
            <span className="flex items-center gap-1">
              {dir === 'ltr' ? (
                <CornerDownRight className="w-3 h-3 shrink-0" />
              ) : (
                <CornerDownLeft className="w-3 h-3 shrink-0" />
              )}
              <span>
                {subStats.completed}/{subStats.total} مهام فرعية
              </span>
            </span>
            <span className="w-12 h-1 rounded-full bg-[var(--cu-bg-app)] overflow-hidden shrink-0">
              <span
                className="block h-full bg-[var(--cu-status-done)] transition-all"
                style={{ width: `${subStats.percent}%` }}
              />
            </span>
          </button>

          {subtasksExpanded && !isOverlay && (
            <div className="space-y-1 pt-0.5">
              {(task.subtasks ?? []).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void onToggleSubtask(task.id, st.id);
                  }}
                  className="w-full flex items-center gap-1.5 text-start text-[11px] hover:bg-[var(--cu-bg-app)] rounded px-1 py-0.5 cursor-pointer transition-colors"
                >
                  <span
                    className={`w-3.5 h-3.5 rounded-[3px] border flex items-center justify-center shrink-0 ${
                      st.isCompleted
                        ? 'bg-[var(--cu-status-done)] border-[var(--cu-status-done)] text-white'
                        : 'border-[var(--cu-border-strong)]'
                    }`}
                  >
                    {st.isCompleted && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                  </span>
                  <span
                    dir="auto"
                    className={`truncate ${
                      st.isCompleted
                        ? 'line-through text-[var(--cu-text-muted)]'
                        : 'text-[var(--cu-text-secondary)]'
                    }`}
                  >
                    {st.title}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      </div>
    </div>
  );
});
KanbanCardBody.displayName = 'KanbanCardBody';

type SortableCardProps = CardContentProps;

const SortableKanbanCard: React.FC<SortableCardProps> = React.memo((props) => {
  const isMobile = Boolean(props.isMobile);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: props.task.id,
  });

  // Stabilize dnd-kit drag listeners via ref so KanbanCardBody stays memoized across drag/render ticks
  const listenersRef = useRef(listeners);
  listenersRef.current = listeners;
  const stableDragListeners = useMemo(
    () =>
      ({
        onPointerDown: (e: React.PointerEvent<HTMLElement>) =>
          (listenersRef.current?.onPointerDown as ((ev: React.PointerEvent<HTMLElement>) => void) | undefined)?.(e),
        onKeyDown: (e: React.KeyboardEvent<HTMLElement>) =>
          (listenersRef.current?.onKeyDown as ((ev: React.KeyboardEvent<HTMLElement>) => void) | undefined)?.(e),
        onTouchStart: (e: React.TouchEvent<HTMLElement>) =>
          (listenersRef.current?.onTouchStart as ((ev: React.TouchEvent<HTMLElement>) => void) | undefined)?.(e),
        onMouseDown: (e: React.MouseEvent<HTMLElement>) =>
          (listenersRef.current?.onMouseDown as ((ev: React.MouseEvent<HTMLElement>) => void) | undefined)?.(e),
      }) as ReturnType<typeof useSortable>['listeners'],
    []
  );

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.35 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className="cursor-grab active:cursor-grabbing touch-manipulation select-none"
    >
      <KanbanCardBody
        {...props}
        isMobile={isMobile}
        dragHandleAttributes={isMobile ? attributes : undefined}
        dragHandleListeners={isMobile ? stableDragListeners : undefined}
      />
    </div>
  );
});
SortableKanbanCard.displayName = 'SortableKanbanCard';

interface KanbanColumnProps {
  dir: 'ltr' | 'rtl';
  group: WorkTaskGroup;
  groupBy: WorkBoardGroupBy;
  projects: LifeProject[];
  projectMap: Map<string, LifeProject>;
  workstreamMap: Map<string, Workstream>;
  taskMap: Map<string, LifeTask>;
  assigneeOptions: WorkAssigneeOption[];
  availableTags: string[];
  cardFields: WorkBoardCardFields;
  defaultExpandSubtasks: boolean;
  isCollapsed: boolean;
  isActiveDropTarget: boolean;
  onToggleCollapseCol: (colKey: string) => void;
  focusedTaskId: string | null;
  recentlyUpdatedTaskId?: string | null;
  activeFocusStartedAt?: string | null;
  elapsedSeconds?: number;
  onSelectTask: (taskId: string) => void;
  onQuickAdd: (payload: BoardQuickAddPayload) => Promise<void>;
  onPatchTask: (taskId: string, patch: Partial<LifeTask>, promptWaiting?: boolean) => Promise<void>;
  onDuplicateTask: (taskId: string) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onToggleSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  onToggleFocus: (taskId: string) => Promise<void>;
  onOpenTaskMenu?: (task: LifeTask, position: { x: number; y: number }) => void;
  onPreviewCover?: (task: LifeTask, initialUrl: string) => void;
  dailyPlanTaskIds?: Set<string>;
  onToggleDailyPlan?: (taskId: string) => void;
  renamingTaskId?: string | null;
  onCommitRename?: (taskId: string, nextTitle: string) => Promise<void>;
  onCancelRename?: () => void;
  readOnly: boolean;
  isMobile: boolean;
  isFirstColumn?: boolean;
}

const KanbanColumn: React.FC<KanbanColumnProps> = React.memo(({
  dir,
  group,
  groupBy,
  projects,
  projectMap,
  workstreamMap,
  taskMap,
  assigneeOptions,
  availableTags,
  cardFields,
  defaultExpandSubtasks,
  isCollapsed,
  isActiveDropTarget,
  onToggleCollapseCol,
  focusedTaskId,
  recentlyUpdatedTaskId = null,
  activeFocusStartedAt = null,
  elapsedSeconds = 0,
  onSelectTask,
  onQuickAdd,
  onPatchTask,
  onDuplicateTask,
  onDeleteTask,
  onToggleSubtask,
  onToggleFocus,
  onOpenTaskMenu,
  onPreviewCover,
  dailyPlanTaskIds,
  onToggleDailyPlan,
  renamingTaskId = null,
  onCommitRename,
  onCancelRename,
  readOnly,
  isMobile,
  isFirstColumn = false,
}) => {
  const isRtl = dir === 'rtl';
  const { setNodeRef, isOver } = useDroppable({
    id: `col:${group.key}`,
  });

  const [isAdding, setIsAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [draftDescription, setDraftDescription] = useState('');
  const [showDetails, setShowDetails] = useState(false);
  const [draftPriority, setDraftPriority] = useState<TaskPriority | undefined>(undefined);
  const [draftStartDate, setDraftStartDate] = useState('');
  const [draftDueDate, setDraftDueDate] = useState('');
  const [draftAssignee, setDraftAssignee] = useState<string | undefined>(undefined);
  const [draftTags, setDraftTags] = useState<string[]>([]);
  const [stagedImages, setStagedImages] = useState<
    Array<{ id: string; file: File; previewUrl: string }>
  >([]);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const detailsRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const quickAddRef = useRef<HTMLDivElement | null>(null);
  const stagedImagesRef = useRef(stagedImages);
  stagedImagesRef.current = stagedImages;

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
          id: `stg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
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

  const resetQuickAdd = useCallback(() => {
    setDraft('');
    setDraftDescription('');
    setShowDetails(false);
    setDraftPriority(undefined);
    setDraftStartDate('');
    setDraftDueDate('');
    setDraftAssignee(undefined);
    setDraftTags([]);
    clearStagedImages();
    setIsAdding(false);
  }, [clearStagedImages]);

  useEffect(() => {
    if (!isAdding) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (quickAddRef.current?.contains(target)) return;
      if (
        target.closest(
          '[data-work-popover="true"], [data-radix-popper-content-wrapper], [role="dialog"]'
        )
      ) {
        return;
      }
      if (!draft.trim() && !draftDescription.trim() && stagedImages.length === 0) {
        resetQuickAdd();
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [isAdding, draft, draftDescription, stagedImages.length, resetQuickAdd]);

  const derivedQuickFields = useMemo(
    () => deriveQuickTaskFields(draft, draftDescription),
    [draft, draftDescription]
  );

  const canSubmitQuickAdd = Boolean(derivedQuickFields || stagedImages.length > 0);

  const submitAdd = async (openInDetails = false) => {
    const fields =
      deriveQuickTaskFields(draft, draftDescription) ??
      (stagedImages.length > 0
        ? { title: isRtl ? 'صورة مرفقة' : 'Attached image', description: undefined }
        : null);
    if (!fields) return;
    const pendingFiles = stagedImages.map((s) => s.file);
    const payload: BoardQuickAddPayload = {
      title: fields.title,
      description: fields.description,
      columnKey: group.key,
      priority: draftPriority,
      startDate: draftStartDate || undefined,
      dueDate: draftDueDate || undefined,
      assignedUserId: draftAssignee,
      tags: draftTags.length > 0 ? draftTags : undefined,
      ...(pendingFiles.length > 0 ? { pendingFiles } : {}),
      ...(openInDetails ? { openInDetails: true } : {}),
    };
    setDraft('');
    setDraftDescription('');
    setDraftStartDate('');
    setDraftDueDate('');
    setDraftTags([]);
    clearStagedImages();
    if (openInDetails) {
      setShowDetails(false);
      setIsAdding(false);
    }
    await onQuickAdd(payload);
    if (!openInDetails) {
      requestAnimationFrame(() =>
        showDetails ? detailsRef.current?.focus() : inputRef.current?.focus()
      );
    }
  };

  const openQuickAdd = () => {
    setIsAdding(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const colBgStyle: React.CSSProperties = {
    backgroundColor: group.columnTint || 'var(--cu-bg-column)',
  };

  // Collapsed slim vertical rail (wraps tightly around dot + count + label)
  if (isCollapsed) {
    return (
      <button
        ref={setNodeRef}
        type="button"
        onClick={() => onToggleCollapseCol(group.key)}
        style={colBgStyle}
        data-cu-board-col="true"
        className={`w-10 shrink-0 h-fit rounded-[var(--cu-radius-lg)] border flex flex-col items-center justify-start gap-2.5 py-3 px-1.5 cursor-pointer transition-all hover:brightness-95 dark:hover:brightness-110 ${
          isOver || isActiveDropTarget
            ? 'border-[var(--cu-accent)] ring-1 ring-[var(--cu-accent)]/40'
            : 'border-[var(--cu-border)]'
        }`}
        title={isRtl ? `توسيع عمود ${group.label}` : `Expand ${group.label}`}
      >
        {groupBy === 'status' ? (
          <WorkStatusIcon
            category={group.statusCategory ?? inferStatusCategory(group.key)}
            color={group.color}
            size="sm"
          />
        ) : (
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: group.color }}
          />
        )}
        <span
          className="text-xs font-extrabold text-[var(--cu-text-primary)] whitespace-nowrap"
          style={{ writingMode: 'vertical-rl' }}
        >
          {group.label}
        </span>
        <span className="text-[11px] font-mono font-bold text-[var(--cu-text-muted)]">
          {group.tasks.length}
        </span>
      </button>
    );
  }

  const draftPriorityMeta = draftPriority ? CLICKUP_PRIORITY_MAP[draftPriority] : null;
  const draftAssigneeMeta = draftAssignee
    ? assigneeOptions.find((a) => a.id === draftAssignee)
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={colBgStyle}
      data-cu-board-col="true"
      data-board-col={group.key}
      className={`w-[86vw] max-w-[336px] md:w-[300px] shrink-0 snap-center md:snap-align-none flex flex-col max-h-full rounded-[var(--cu-radius-lg)] border transition-colors ${
        isOver || isActiveDropTarget
          ? 'border-[var(--cu-accent)] ring-1 ring-[var(--cu-accent)]/40'
          : 'border-[var(--cu-border)]'
      }`}
    >
      {/* Column Header */}
      <div className="px-2.5 h-10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          {groupBy === 'status' ? (
            (() => {
              const isLightBg = isLightStatusColor(group.color);
              return (
                <span
                  data-preserve-white={!isLightBg ? true : undefined}
                  className={`h-6 px-2.5 rounded-[var(--cu-radius-sm)] text-[11px] font-bold flex items-center gap-1.5 shrink-0 shadow-xs ${
                    isLightBg ? 'text-[#1d2129]' : 'text-white text-on-accent'
                  }`}
                  style={{ backgroundColor: group.color }}
                >
                  <StatusPillIcon category={group.statusCategory ?? inferStatusCategory(group.key)} />
                  <span dir="auto">{group.label}</span>
                </span>
              );
            })()
          ) : (
            <span className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--cu-text-primary)] truncate">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: group.color }}
              />
              <span dir="auto" className="truncate">{group.label}</span>
            </span>
          )}
          <span className="text-[11px] font-mono font-bold text-[var(--cu-text-muted)]">
            {group.tasks.length}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {group.totalTrackedMinutes > 0 && (
            <span
              className="text-[10px] font-mono text-[var(--cu-text-muted)] me-1"
              title={
                group.totalBillableAmount > 0
                  ? formatCurrencyCompact(group.totalBillableAmount, group.currency)
                  : undefined
              }
            >
              {formatMinutesCompact(group.totalTrackedMinutes)}
            </span>
          )}
          {!readOnly && (
            <button
              type="button"
              onClick={openQuickAdd}
              className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer transition-colors"
              title="إضافة مهمة في هذا العمود"
              aria-label="إضافة مهمة"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onToggleCollapseCol(group.key)}
            className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer transition-colors"
            title="طي العمود"
            aria-label="طي العمود"
          >
            {dir === 'ltr' ? (
              <PanelLeftClose className="w-3.5 h-3.5" />
            ) : (
              <PanelRightClose className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Cards Scroll Area */}
      <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-2 min-h-[100px]">
        <SortableContext
          items={group.tasks.map((t) => t.id)}
          strategy={verticalListSortingStrategy}
        >
          {(() => {
            let priorityCoversAssigned = 0;
            return group.tasks.map((task) => {
              const project = task.projectId ? projectMap.get(task.projectId) : undefined;
              const wsId = resolveTaskWorkstreamId(task, projectMap);
              const workstream = wsId ? workstreamMap.get(wsId) : undefined;
              const blockedCount = getBlockedByCount(task, taskMap);
              const hasCoverImage =
                isFirstColumn &&
                cardFields.showCover &&
                (task.attachments ?? []).some((a) => a.isCover && isImageMimeType(a.mimeType));
              const isPriorityCover = hasCoverImage && priorityCoversAssigned < 2;
              if (isPriorityCover) priorityCoversAssigned += 1;
              return (
                <SortableKanbanCard
                  key={task.id}
                  dir={dir}
                  task={task}
                  isMobile={isMobile}
                  isPriorityCover={isPriorityCover}
                projects={projects}
                project={project}
                workstream={workstream}
                assigneeOptions={assigneeOptions}
                availableTags={availableTags}
                blockedCount={blockedCount}
                cardFields={cardFields}
                defaultExpandSubtasks={defaultExpandSubtasks}
                isFocused={focusedTaskId === task.id}
                isRecentlyUpdated={recentlyUpdatedTaskId === task.id}
                activeFocusStartedAt={focusedTaskId === task.id ? activeFocusStartedAt : null}
                elapsedSeconds={elapsedSeconds}
                onSelectTask={onSelectTask}
                onPatchTask={onPatchTask}
                onDuplicateTask={onDuplicateTask}
                onDeleteTask={onDeleteTask}
                onToggleSubtask={onToggleSubtask}
                onToggleFocus={onToggleFocus}
                onOpenTaskMenu={onOpenTaskMenu}
                onPreviewCover={onPreviewCover}
                isInDailyPlan={dailyPlanTaskIds?.has(task.id)}
                onToggleDailyPlan={onToggleDailyPlan}
                isRenaming={renamingTaskId === task.id}
                onCommitRename={onCommitRename}
                onCancelRename={onCancelRename}
              />
              );
            });
          })()}
        </SortableContext>

        {group.tasks.length === 0 && !isAdding && (
          <div className="h-14 rounded-xl border border-dashed border-[var(--cu-border-strong)]/60 flex items-center justify-center text-[11px] text-[var(--cu-text-muted)]">
            {isRtl ? 'اسحب مهمة هنا' : 'Drop a task here'}
          </div>
        )}

        {/* ClickUp-style Inline Quick Add Card */}
        {readOnly ? null : isAdding ? (
          <div
            ref={quickAddRef}
            onPaste={(e) => {
              const pastedImages = extractPastedImageFiles(e.clipboardData);
              if (pastedImages.length > 0) {
                e.preventDefault();
                e.stopPropagation();
                stageImageFiles(pastedImages);
              }
            }}
            className="rounded-[var(--cu-radius-md)] border border-[var(--cu-accent)] bg-[var(--cu-bg-surface)] p-3 space-y-2 shadow-sm"
          >
            <div className="flex items-center gap-1.5">
              <Input
                ref={inputRef}
                dir="auto"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onPaste={(e) => {
                  const pastedImages = extractPastedImageFiles(e.clipboardData);
                  if (pastedImages.length > 0) {
                    e.preventDefault();
                    e.stopPropagation();
                    stageImageFiles(pastedImages);
                    return;
                  }
                  const split = splitMultiLinePaste(e.clipboardData.getData('text'));
                  if (!split) return;
                  e.preventDefault();
                  setDraft(split.title);
                  setDraftDescription((prev) =>
                    prev ? `${prev}\n${split.description}` : split.description
                  );
                  setShowDetails(true);
                  requestAnimationFrame(() => detailsRef.current?.focus());
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    setShowDetails(true);
                    requestAnimationFrame(() => detailsRef.current?.focus());
                  } else if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void submitAdd();
                  } else if (e.key === 'Escape') {
                    resetQuickAdd();
                  }
                }}
                placeholder={
                  !draft && showDetails && derivedQuickFields
                    ? isRtl
                      ? `تلقائي: ${derivedQuickFields.title}`
                      : `Auto: ${derivedQuickFields.title}`
                    : isRtl
                    ? 'اسم المهمة (Shift+Enter للتفاصيل)...'
                    : 'Task Name (Shift+Enter for details)...'
                }
                className="h-7 px-1 py-0 flex-1 min-w-0 rounded-[var(--cu-radius-sm)] border-0 bg-transparent text-[13px] font-medium text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus-visible:ring-0"
              />
              <button
                type="button"
                aria-pressed={showDetails}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setShowDetails((prev) => {
                    const next = !prev;
                    if (next) requestAnimationFrame(() => detailsRef.current?.focus());
                    return next;
                  });
                }}
                title={isRtl ? 'كتابة التفاصيل أولاً (Shift+Enter)' : 'Details first (Shift+Enter)'}
                className={`w-7 h-7 rounded-[var(--cu-radius-sm)] border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                  showDetails || draftDescription.trim()
                    ? 'border-[var(--cu-accent)]/45 bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                    : 'border-transparent text-[var(--cu-text-muted)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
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
                className={`w-7 h-7 rounded-[var(--cu-radius-sm)] border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                  stagedImages.length > 0
                    ? 'border-[var(--cu-accent)]/45 bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                    : 'border-transparent text-[var(--cu-text-muted)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!canSubmitQuickAdd}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => void submitAdd(true)}
                title={
                  isRtl
                    ? 'حفظ وفتح في نافذة التفاصيل'
                    : 'Save & open in details'
                }
                aria-label={isRtl ? 'فتح في التفاصيل' : 'Open in details'}
                className="w-7 h-7 rounded-[var(--cu-radius-sm)] border border-transparent text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] hover:bg-[var(--cu-accent-soft)] disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-preserve-white
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => void submitAdd(false)}
                disabled={!canSubmitQuickAdd}
                className="h-7 px-2.5 rounded-[var(--cu-radius-sm)] bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] disabled:opacity-45 text-white text-on-accent text-[11.5px] font-bold flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
              >
                <span>{isRtl ? 'حفظ' : 'Save'}</span>
                <span className="text-[10.5px] opacity-90">↵</span>
              </button>
            </div>

            {showDetails && (
              <textarea
                ref={detailsRef}
                dir="auto"
                rows={3}
                value={draftDescription}
                onChange={(e) => setDraftDescription(e.target.value)}
                onPaste={(e) => {
                  const pastedImages = extractPastedImageFiles(e.clipboardData);
                  if (pastedImages.length > 0) {
                    e.preventDefault();
                    e.stopPropagation();
                    stageImageFiles(pastedImages);
                  }
                }}
                onKeyDown={(e) => {
                  if (handleBulletTextareaKeyDown(e, draftDescription, setDraftDescription)) return;
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault();
                    void submitAdd(false);
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    if (!draftDescription.trim() && !draft.trim() && stagedImages.length === 0) {
                      resetQuickAdd();
                    } else {
                      setShowDetails(false);
                    }
                  }
                }}
                placeholder={
                  isRtl
                    ? 'اكتب التفاصيل مباشرة هنا... (العنوان اختياري · Ctrl+V للصور · Ctrl+Enter للحفظ)'
                    : 'Write details directly... (title optional · Ctrl+V for images · Ctrl+Enter to save)'
                }
                className="w-full p-2 rounded-[var(--cu-radius-sm)] border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs leading-relaxed text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)] resize-y min-h-[64px]"
              />
            )}

            {stagedImages.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                {stagedImages.map((img) => (
                  <div
                    key={img.id}
                    className="relative w-14 h-12 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-app)] overflow-hidden shrink-0"
                  >
                    <img
                      src={img.previewUrl}
                      alt={img.file.name}
                      loading="lazy"
                      decoding="async"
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

            <div className="space-y-1">
              {/* Row 1: Add assignee (always shown & aligned) */}
              <WorkAssigneePopover
                dir={dir}
                mode="single"
                value={draftAssignee}
                options={assigneeOptions}
                onChange={setDraftAssignee}
                ariaLabel={isRtl ? 'إضافة مسؤول' : 'Add assignee'}
                className="w-full"
                renderTrigger={() => (
                  <span className="w-full h-7 px-1.5 rounded-[var(--cu-radius-sm)] flex items-center gap-2 text-[12px] text-[var(--cu-text-secondary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer transition-colors">
                    <UserRound className="w-4 h-4 text-[var(--cu-text-muted)] shrink-0" strokeWidth={1.75} />
                    <span dir="auto" className={draftAssigneeMeta ? 'truncate font-medium text-[var(--cu-text-primary)]' : 'truncate text-[var(--cu-text-muted)]'}>
                      {draftAssigneeMeta?.label || (isRtl ? 'إضافة مسؤول' : 'Add assignee')}
                    </span>
                  </span>
                )}
              />

              {/* Row 2: Add dates (same icon column & height) */}
              <ClickUpDateRangePicker
                dir={dir}
                startDate={draftStartDate || undefined}
                dueDate={draftDueDate || undefined}
                onChange={({ startDate, dueDate }) => {
                  setDraftStartDate(startDate ?? '');
                  setDraftDueDate(dueDate ?? '');
                }}
                placeholder={isRtl ? 'إضافة تاريخ' : 'Add dates'}
                className="w-full max-w-none min-h-7 md:min-h-7 md:h-7 h-7 px-1.5 gap-2 rounded-[var(--cu-radius-sm)] text-[12px] text-[var(--cu-text-secondary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] justify-start"
                ariaLabel={isRtl ? 'إضافة تاريخ' : 'Add dates'}
              />

              {/* Row 3: Add priority (aligned via WorkCompactSelect without extra trigger padding) */}
              <WorkCompactSelect
                dir={dir}
                value={draftPriority ?? ''}
                onChange={(val) => setDraftPriority((val || undefined) as TaskPriority | undefined)}
                options={CLICKUP_PRIORITIES.map((p) => ({
                  value: p.key,
                  label: isRtl ? p.labelAr : p.labelEn,
                  icon: <Flag className="w-3.5 h-3.5" style={{ color: p.color, fill: p.color }} />,
                }))}
                searchable={false}
                placeholder={isRtl ? 'إضافة أولوية' : 'Add priority'}
                menuWidth={168}
                ariaLabel={isRtl ? 'إضافة أولوية' : 'Add priority'}
                renderTrigger={() => (
                  <span className="w-full h-7 px-1.5 rounded-[var(--cu-radius-sm)] flex items-center gap-2 text-[12px] text-[var(--cu-text-secondary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer transition-colors">
                    <Flag
                      className="w-4 h-4 shrink-0 text-[var(--cu-text-muted)]"
                      strokeWidth={1.75}
                      style={
                        draftPriorityMeta
                          ? { color: draftPriorityMeta.color, fill: draftPriorityMeta.color }
                          : undefined
                      }
                    />
                    <span className={draftPriorityMeta ? 'truncate font-medium text-[var(--cu-text-primary)]' : 'truncate text-[var(--cu-text-muted)]'}>
                      {draftPriorityMeta
                        ? isRtl
                          ? draftPriorityMeta.labelAr
                          : draftPriorityMeta.labelEn
                        : isRtl
                        ? 'إضافة أولوية'
                        : 'Add priority'}
                    </span>
                  </span>
                )}
              />

              {/* Row 4: Add tag (same icon column & height, inline chips when chosen) */}
              <WorkTagsPopover
                dir={dir}
                value={draftTags}
                availableTags={availableTags}
                onChange={setDraftTags}
                ariaLabel={isRtl ? 'إضافة وسم' : 'Add tag'}
                className="w-full"
                renderTrigger={({ tags }) => (
                  <span className="w-full h-7 px-1.5 rounded-[var(--cu-radius-sm)] flex items-center gap-2 text-[12px] text-[var(--cu-text-secondary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer transition-colors min-w-0">
                    <Tag className="w-4 h-4 text-[var(--cu-text-muted)] shrink-0" strokeWidth={1.75} />
                    {tags.length === 0 ? (
                      <span className="truncate text-[var(--cu-text-muted)]">
                        {isRtl ? 'إضافة وسم' : 'Add tag'}
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 min-w-0 flex-1 overflow-hidden">
                        {tags.slice(0, 2).map((tag) => (
                          <span
                            key={tag}
                            dir="auto"
                            className="h-[18px] px-1.5 rounded-[var(--cu-radius-xs)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[10.5px] font-semibold inline-flex items-center truncate max-w-[84px]"
                          >
                            {tag}
                          </span>
                        ))}
                        {tags.length > 2 && (
                          <span className="text-[10px] font-mono text-[var(--cu-text-muted)]">
                            +{tags.length - 2}
                          </span>
                        )}
                      </span>
                    )}
                  </span>
                )}
              />
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={openQuickAdd}
            className="w-full h-8 px-2.5 rounded-lg flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isRtl ? 'إضافة مهمة' : 'Add Task'}</span>
          </button>
        )}
      </div>
    </div>
  );
});
KanbanColumn.displayName = 'KanbanColumn';

export const WorkKanbanView: React.FC<WorkKanbanViewProps> = React.memo(({
  dir = 'ltr',
  groups,
  allTasks,
  groupBy,
  projects,
  workstreams,
  assigneeOptions = [],
  availableTags = [],
  cardFields,
  defaultExpandSubtasks = false,
  focusedTaskId,
  recentlyUpdatedTaskId = null,
  activeFocusStartedAt = null,
  elapsedSeconds = 0,
  onSelectTask,
  onMoveTask,
  onQuickAdd,
  onPatchTask,
  onDuplicateTask,
  onDeleteTask,
  onToggleSubtask,
  onToggleFocus,
  onOpenTaskMenu,
  dailyPlanTaskIds,
  onToggleDailyPlan,
  renamingTaskId = null,
  onCommitRename,
  onCancelRename,
  onAddGroup,
  onQuickCreateStatus,
  readOnly = false,
}) => {
  const isRtl = dir === 'rtl';
  const isMobile = useIsMobile();
  const [collapsedCols, setCollapsedCols] = useState<Set<string>>(() => loadCollapsedCols());
  const [lightboxState, setLightboxState] = useState<{ items: LightboxImageItem[]; index: number } | null>(null);

  const handlePreviewCover = useCallback((task: LifeTask, initialUrl: string) => {
    const imageAtts = (task.attachments ?? []).filter((a) => isImageMimeType(a.mimeType));
    if (imageAtts.length === 0) return;
    const coverIdx = Math.max(0, imageAtts.findIndex((a) => a.isCover));
    const items: LightboxImageItem[] = imageAtts.map((a, idx) => ({
      id: a.id,
      name: a.name,
      storagePath: a.storagePath,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
      initialUrl: idx === coverIdx ? initialUrl : undefined,
    }));
    setLightboxState({ items, index: coverIdx });
  }, []);
  const [dragState, setDragState] = useState<{
    activeTaskId: string | null;
    overColumnKey: string | null;
    overTaskId: string | null;
  }>({ activeTaskId: null, overColumnKey: null, overTaskId: null });

  // Inline "+ Add group" status creator state
  const [addingStatus, setAddingStatus] = useState(false);
  const [newStatusName, setNewStatusName] = useState('');
  const [newStatusColor, setNewStatusColor] = useState(STATUS_COLOR_PALETTE[6]);
  const [newStatusCategory, setNewStatusCategory] = useState<WorkStatusCategory>('active');
  const [showCustomHex, setShowCustomHex] = useState(false);
  const [customHex, setCustomHex] = useState('#7b68ee');
  const addStatusWrapRef = useRef<HTMLDivElement | null>(null);
  const addStatusInputRef = useRef<HTMLInputElement | null>(null);

  // Guaranteed smooth horizontal auto-scroll while dragging near board edges
  const boardScrollRef = useRef<HTMLDivElement | null>(null);
  const pointerXRef = useRef<number | null>(null);

  useEffect(() => {
    if (!dragState.activeTaskId) {
      pointerXRef.current = null;
      return;
    }
    const onPointerMove = (e: PointerEvent) => {
      pointerXRef.current = e.clientX;
    };
    const onTouchMove = (e: TouchEvent) => {
      const x = e.touches[0]?.clientX;
      if (typeof x === 'number') pointerXRef.current = x;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    let rafId = 0;
    const step = () => {
      const el = boardScrollRef.current;
      const clientX = pointerXRef.current;
      if (el && clientX !== null) {
        const rect = el.getBoundingClientRect();
        const edge = 72;
        if (clientX > rect.right - edge) {
          const ratio = Math.min(1, (clientX - (rect.right - edge)) / edge);
          el.scrollLeft += Math.ceil(6 + ratio * 16);
        } else if (clientX < rect.left + edge) {
          const ratio = Math.min(1, (rect.left + edge - clientX) / edge);
          el.scrollLeft -= Math.ceil(6 + ratio * 16);
        }
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('touchmove', onTouchMove);
      cancelAnimationFrame(rafId);
    };
  }, [dragState.activeTaskId]);

  useEffect(() => {
    if (!addingStatus) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || addStatusWrapRef.current?.contains(target)) return;
      setAddingStatus(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [addingStatus]);

  const submitNewStatus = () => {
    const label = newStatusName.trim();
    if (!label || !onQuickCreateStatus) return;
    onQuickCreateStatus({ label, color: newStatusColor, category: newStatusCategory });
    setNewStatusName('');
    setShowCustomHex(false);
    setAddingStatus(false);
  };

  const projectMap = useMemo(() => buildProjectMap(projects), [projects]);
  const workstreamMap = useMemo(() => buildWorkstreamMap(workstreams), [workstreams]);
  const taskMap = useMemo(() => new Map(allTasks.map((t) => [t.id, t])), [allTasks]);

  // Use MouseSensor + long-press TouchSensor so PointerSensor never fights touch dragging!
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const jumpToMobileColumn = (colKey: string) => {
    const container = boardScrollRef.current;
    if (!container) return;
    if (collapsedCols.has(colKey)) {
      setCollapsedCols((prev) => {
        const next = new Set(prev);
        next.delete(colKey);
        saveCollapsedCols(next);
        return next;
      });
    }
    requestAnimationFrame(() => {
      const target = container.querySelector<HTMLElement>(`[data-board-col="${colKey}"]`);
      target?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    });
  };

  const toggleCollapseCol = useCallback((key: string) => {
    setCollapsedCols((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      saveCollapsedCols(next);
      return next;
    });
  }, []);

  const findColumnKeyOfId = (id: string): string | undefined => {
    if (id.startsWith('col:')) return id.slice(4);
    return groups.find((g) => g.tasks.some((t) => t.id === id))?.key;
  };

  // Live preview groups computed during onDragOver (zero state mutation of source tasks)
  const displayGroups = useMemo(() => {
    const { activeTaskId, overColumnKey, overTaskId } = dragState;
    if (!activeTaskId || !overColumnKey) return groups;

    const sourceCol = groups.find((g) => g.tasks.some((t) => t.id === activeTaskId));
    if (!sourceCol || sourceCol.key === overColumnKey) return groups;

    const movingTask = sourceCol.tasks.find((t) => t.id === activeTaskId);
    if (!movingTask) return groups;

    return groups.map((g) => {
      if (g.key === sourceCol.key) {
        return { ...g, tasks: g.tasks.filter((t) => t.id !== activeTaskId) };
      }
      if (g.key === overColumnKey) {
        const nextTasks = [...g.tasks];
        const insertIdx = overTaskId ? nextTasks.findIndex((t) => t.id === overTaskId) : -1;
        if (insertIdx >= 0) nextTasks.splice(insertIdx, 0, movingTask);
        else nextTasks.push(movingTask);
        return { ...g, tasks: nextTasks };
      }
      return g;
    });
  }, [groups, dragState]);

  const activeTask = useMemo(() => {
    if (!dragState.activeTaskId) return null;
    return taskMap.get(dragState.activeTaskId) ?? null;
  }, [dragState.activeTaskId, taskMap]);

  const handleDragStart = (event: DragStartEvent) => {
    const id = String(event.active.id);
    setDragState({
      activeTaskId: id,
      overColumnKey: findColumnKeyOfId(id) ?? null,
      overTaskId: null,
    });
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) return;

    const overColKey = findColumnKeyOfId(overId);
    if (!overColKey) return;

    const nextOverTaskId = overId.startsWith('col:') ? null : overId;
    setDragState((prev) => {
      if (prev.overColumnKey === overColKey && prev.overTaskId === nextOverTaskId) {
        return prev;
      }
      return {
        activeTaskId: activeId,
        overColumnKey: overColKey,
        overTaskId: nextOverTaskId,
      };
    });
  };

  const collisionDetection = useCallback<CollisionDetection>((args) => {
    const pointerCollisions = pointerWithin(args);
    if (pointerCollisions.length > 0) return pointerCollisions;
    return closestCorners(args);
  }, []);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    const fallbackOverCol = dragState.overColumnKey;
    const fallbackOverTask = dragState.overTaskId;
    setDragState({ activeTaskId: null, overColumnKey: null, overTaskId: null });

    if (readOnly || (!over && !fallbackOverCol)) return;

    const draggedId = String(active.id);
    const overId = over ? String(over.id) : null;
    // When displayGroups has already moved the card into overColumnKey during onDragOver,
    // over.id can match draggedId — always prefer fallbackOverCol in that case!
    const targetColKey =
      overId && overId !== draggedId
        ? findColumnKeyOfId(overId) ?? fallbackOverCol
        : fallbackOverCol ?? (overId ? findColumnKeyOfId(overId) : undefined);
    if (!targetColKey) return;

    const targetCol = groups.find((g) => g.key === targetColKey);
    if (!targetCol) return;

    const targetTaskId =
      overId && !overId.startsWith('col:') && overId !== draggedId
        ? overId
        : fallbackOverTask && fallbackOverTask !== draggedId
        ? fallbackOverTask
        : null;
    const overIndex = targetTaskId ? targetCol.tasks.findIndex((t) => t.id === targetTaskId) : -1;
    void onMoveTask(draggedId, targetColKey, overIndex >= 0 ? overIndex : targetCol.tasks.length);
  };

  const handleDragCancel = () => {
    setDragState({ activeTaskId: null, overColumnKey: null, overTaskId: null });
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      autoScroll={false}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[var(--cu-bg-app)]">
        {/* Mobile Status Quick-Jump Strip */}
        {isMobile && displayGroups.length > 0 && (
          <div
            dir={dir}
            className="shrink-0 px-2.5 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-[var(--cu-border)] bg-[var(--cu-bg-surface)]"
          >
            {displayGroups.map((g) => (
              <button
                key={`jump-${g.key}`}
                type="button"
                onClick={() => jumpToMobileColumn(g.key)}
                className="h-7 px-2.5 rounded-sm border border-[var(--cu-border)] bg-[var(--cu-bg-app)] active:bg-[var(--cu-accent-soft)] flex items-center gap-1.5 text-[11px] font-bold text-[var(--cu-text-primary)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span
                  className="w-2 h-2 rounded-sm shrink-0"
                  style={{ backgroundColor: g.color }}
                />
                <span dir="auto">{g.label}</span>
                <span className="text-[10px] font-mono text-[var(--cu-text-muted)] tabular-nums">
                  {g.tasks.length}
                </span>
              </button>
            ))}
            {!readOnly &&
              (groupBy === 'status'
                ? Boolean(onQuickCreateStatus)
                : groupBy === 'project' || groupBy === 'workstream') && (
                <button
                  type="button"
                  onClick={() =>
                    addStatusWrapRef.current?.scrollIntoView({
                      behavior: 'smooth',
                      inline: 'center',
                      block: 'nearest',
                    })
                  }
                  className="h-7 px-2.5 rounded-sm border border-dashed border-[var(--cu-accent-border)] bg-[var(--cu-accent-soft)]/50 text-[var(--cu-accent)] flex items-center gap-1 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
                  aria-label={isRtl ? 'إضافة مجموعة' : 'Add group'}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isRtl ? 'مجموعة' : 'Group'}</span>
                </button>
              )}
          </div>
        )}

        <div
          ref={boardScrollRef}
          className={cn(
            'flex-1 overflow-x-auto overflow-y-hidden bg-[var(--cu-bg-app)] p-2.5 sm:p-3 scroll-px-2.5',
            dragState.activeTaskId ? 'snap-none' : 'snap-x snap-mandatory md:snap-none'
          )}
        >
        <div className="flex items-start gap-2.5 h-full min-w-max pb-2">
          {displayGroups.map((group, colIdx) => (
            <KanbanColumn
              key={group.key}
              dir={dir}
              isMobile={isMobile}
              isFirstColumn={colIdx === 0}
              group={group}
              groupBy={groupBy}
              projects={projects}
              projectMap={projectMap}
              workstreamMap={workstreamMap}
              taskMap={taskMap}
              assigneeOptions={assigneeOptions}
              availableTags={availableTags}
              cardFields={cardFields}
              defaultExpandSubtasks={defaultExpandSubtasks}
              isCollapsed={collapsedCols.has(group.key)}
              isActiveDropTarget={
                dragState.activeTaskId !== null && dragState.overColumnKey === group.key
              }
              onToggleCollapseCol={toggleCollapseCol}
              focusedTaskId={focusedTaskId}
              recentlyUpdatedTaskId={recentlyUpdatedTaskId}
              activeFocusStartedAt={activeFocusStartedAt}
              elapsedSeconds={elapsedSeconds}
              onSelectTask={onSelectTask}
              onQuickAdd={onQuickAdd}
              onPatchTask={onPatchTask}
              onDuplicateTask={onDuplicateTask}
              onDeleteTask={onDeleteTask}
              onToggleSubtask={onToggleSubtask}
              onToggleFocus={onToggleFocus}
              onOpenTaskMenu={onOpenTaskMenu}
              onPreviewCover={handlePreviewCover}
              dailyPlanTaskIds={dailyPlanTaskIds}
              onToggleDailyPlan={onToggleDailyPlan}
              renamingTaskId={renamingTaskId}
              onCommitRename={onCommitRename}
              onCancelRename={onCancelRename}
              readOnly={readOnly}
            />
          ))}

          {/* End-of-board action: Inline ClickUp "+ Add group" status creator OR Add List/Space */}
          {!readOnly && (groupBy === 'status' ? Boolean(onQuickCreateStatus) : groupBy === 'project' || groupBy === 'workstream') && (
            <div ref={addStatusWrapRef} className="w-[82vw] max-w-[280px] md:w-[248px] shrink-0 snap-center md:snap-align-none space-y-2">
              {groupBy === 'status' ? (
                <>
                  {!addingStatus ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAddingStatus(true);
                        requestAnimationFrame(() => addStatusInputRef.current?.focus());
                      }}
                      className="w-full h-9 px-2.5 rounded-[var(--cu-radius-md)] text-xs font-semibold text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{isRtl ? 'إضافة مجموعة' : 'Add group'}</span>
                    </button>
                  ) : (
                    <>
                      <div className="h-10 px-2.5 rounded-[var(--cu-radius-md)] border-2 border-[var(--cu-accent)] bg-[var(--cu-bg-surface)] shadow-xs flex items-center gap-2">
                        <span
                          className="w-4 h-4 rounded-[4px] shrink-0"
                          style={{ backgroundColor: newStatusColor }}
                        />
                        <input
                          ref={addStatusInputRef}
                          type="text"
                          dir="auto"
                          value={newStatusName}
                          onChange={(e) => setNewStatusName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                              e.preventDefault();
                              submitNewStatus();
                            } else if (e.key === 'Escape') {
                              setAddingStatus(false);
                            }
                          }}
                          placeholder={isRtl ? 'اسم الحالة...' : 'Status name'}
                          className="flex-1 min-w-0 bg-transparent text-xs font-medium text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={submitNewStatus}
                          disabled={!newStatusName.trim()}
                          aria-label={isRtl ? 'إنشاء الحالة' : 'Create status'}
                          className="w-6 h-6 rounded-[var(--cu-radius-xs)] flex items-center justify-center text-[var(--cu-accent)] hover:bg-[var(--cu-accent-soft)] disabled:opacity-40 cursor-pointer shrink-0"
                        >
                          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                        </button>
                      </div>

                      <div className="rounded-[var(--cu-radius-lg)] border border-[var(--cu-border)] bg-[var(--cu-bg-elevated)] shadow-md p-3 space-y-2.5">
                        <div className="space-y-2">
                          <span className="block text-[11px] font-semibold text-[var(--cu-text-secondary)]">
                            {isRtl ? 'اللون' : 'Color'}
                          </span>
                          <div className="grid grid-cols-6 gap-2">
                            {STATUS_COLOR_PALETTE.map((swatch) => (
                              <button
                                key={swatch}
                                type="button"
                                onClick={() => setNewStatusColor(swatch)}
                                aria-label={swatch}
                                className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                                  newStatusColor.toLowerCase() === swatch.toLowerCase()
                                    ? 'ring-2 ring-offset-2 ring-offset-[var(--cu-bg-elevated)] ring-[var(--cu-accent)] scale-105'
                                    : 'hover:scale-105'
                                }`}
                                style={{ backgroundColor: swatch }}
                              />
                            ))}
                          </div>
                        </div>

                        <div className="pt-2 border-t border-[var(--cu-border)] space-y-2">
                          <div className="grid grid-cols-3 gap-1">
                            {(
                              [
                                { key: 'not_started', label: isRtl ? 'لم تبدأ' : 'Not started' },
                                { key: 'active', label: isRtl ? 'نشطة' : 'Active' },
                                { key: 'closed', label: isRtl ? 'مكتملة' : 'Closed' },
                              ] as Array<{ key: WorkStatusCategory; label: string }>
                            ).map((cat) => (
                              <button
                                key={cat.key}
                                type="button"
                                onClick={() => setNewStatusCategory(cat.key)}
                                className={`h-6 px-1 rounded-[var(--cu-radius-xs)] text-[10.5px] font-semibold cursor-pointer transition-colors ${
                                  newStatusCategory === cat.key
                                    ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                                    : 'text-[var(--cu-text-muted)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                                }`}
                              >
                                {cat.label}
                              </button>
                            ))}
                          </div>

                          {!showCustomHex ? (
                            <button
                              type="button"
                              onClick={() => {
                                setCustomHex(newStatusColor);
                                setShowCustomHex(true);
                              }}
                              className="w-full h-7 px-1 rounded-[var(--cu-radius-sm)] flex items-center gap-1.5 text-xs font-medium text-[var(--cu-text-secondary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>{isRtl ? 'إضافة لون مخصص' : 'Add color'}</span>
                            </button>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <span
                                className="w-5 h-5 rounded-[4px] border border-[var(--cu-border)] shrink-0"
                                style={{ backgroundColor: /^#[0-9a-fA-F]{6}$/.test(customHex) ? customHex : newStatusColor }}
                              />
                              <input
                                type="text"
                                dir="ltr"
                                value={customHex}
                                onChange={(e) => {
                                  const next = e.target.value;
                                  setCustomHex(next);
                                  if (/^#[0-9a-fA-F]{6}$/.test(next)) setNewStatusColor(next);
                                }}
                                placeholder="#7b68ee"
                                className="flex-1 min-w-0 h-7 px-2 rounded-[var(--cu-radius-sm)] border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs font-mono focus:outline-none focus:border-[var(--cu-accent)]"
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={onAddGroup}
                  className="w-full h-10 px-3 rounded-[var(--cu-radius-lg)] border border-dashed border-[var(--cu-border-strong)] hover:border-[var(--cu-accent)] hover:bg-[var(--cu-accent-soft)]/50 text-xs font-bold text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {groupBy === 'project'
                      ? isRtl
                        ? 'إضافة مشروع'
                        : 'Add List'
                      : isRtl
                      ? 'إضافة مساحة'
                      : 'Add Space'}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      </div>

      <DragOverlay>
        {activeTask ? (
          <div className="w-[288px]">
            <KanbanCardBody
              dir={dir}
              task={activeTask}
              projects={projects}
              project={activeTask.projectId ? projectMap.get(activeTask.projectId) : undefined}
              workstream={
                resolveTaskWorkstreamId(activeTask, projectMap)
                  ? workstreamMap.get(resolveTaskWorkstreamId(activeTask, projectMap)!)
                  : undefined
              }
              assigneeOptions={assigneeOptions}
              availableTags={availableTags}
              blockedCount={getBlockedByCount(activeTask, taskMap)}
              cardFields={cardFields}
              defaultExpandSubtasks={false}
              isFocused={focusedTaskId === activeTask.id}
              activeFocusStartedAt={focusedTaskId === activeTask.id ? activeFocusStartedAt : null}
              elapsedSeconds={elapsedSeconds}
              onSelectTask={() => {}}
              onPatchTask={async () => {}}
              onDuplicateTask={async () => {}}
              onDeleteTask={async () => {}}
              onToggleSubtask={async () => {}}
              onToggleFocus={async () => {}}
              isOverlay
            />
          </div>
        ) : null}
      </DragOverlay>

      {lightboxState && (
        <WorkImageLightbox
          items={lightboxState.items}
          index={lightboxState.index}
          dir={dir}
          onIndexChange={(nextIndex) =>
            setLightboxState((prev) => (prev ? { ...prev, index: nextIndex } : null))
          }
          onClose={() => setLightboxState(null)}
          onDownload={(item, activeUrl) => {
            void downloadTaskAttachment(item, activeUrl).then((ok) => {
              if (!ok) {
                appFeedback.error(isRtl ? 'تعذر تحميل الصورة' : 'Failed to download image');
              }
            });
          }}
        />
      )}
    </DndContext>
  );
});
WorkKanbanView.displayName = 'WorkKanbanView';
