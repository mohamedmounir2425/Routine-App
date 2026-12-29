import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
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
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  CheckSquare,
  Circle,
  Clock,
  Copy,
  CornerDownLeft,
  CornerDownRight,
  Eye,
  Flag,
  Hourglass,
  Layers,
  List,
  MoreHorizontal,
  PanelLeftClose,
  PanelRightClose,
  Paperclip,
  Pause,
  Play,
  Plus,
  Repeat2,
  Trash2,
} from 'lucide-react';
import { getAttachmentSignedUrl, isImageMimeType } from '../../../db/taskAttachmentStorage';
import { ClickUpDateRangePicker } from './ClickUpDateRangePicker';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../../../components/ui/dropdown-menu';
import { Input } from '../../../components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import type { LifeProject, LifeTask, TaskPriority, Workstream } from '../../../types';
import {
  CLICKUP_PRIORITIES,
  CLICKUP_PRIORITY_MAP,
  formatCurrencyCompact,
  formatElapsedTimer,
  formatMinutesCompact,
  getTaskDueState,
} from '../design/clickupTokens';
import { normalizeTaskStatus } from '../focus/focusEngine';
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
  columnKey: string;
  priority?: TaskPriority;
  dueDate?: string;
}

interface WorkKanbanViewProps {
  dir?: 'ltr' | 'rtl';
  groups: WorkTaskGroup[];
  allTasks: LifeTask[];
  groupBy: WorkBoardGroupBy;
  projects: LifeProject[];
  workstreams: Workstream[];
  cardFields: WorkBoardCardFields;
  defaultExpandSubtasks?: boolean;
  focusedTaskId: string | null;
  elapsedSeconds: number;
  onSelectTask: (taskId: string) => void;
  onMoveTask: (taskId: string, targetColumnKey: string, targetIndex: number) => Promise<void>;
  onQuickAdd: (payload: BoardQuickAddPayload) => Promise<void>;
  onPatchTask: (taskId: string, patch: Partial<LifeTask>, promptWaiting?: boolean) => Promise<void>;
  onDuplicateTask: (taskId: string) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onToggleSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  onToggleFocus: (taskId: string) => Promise<void>;
  onAddGroup: () => void;
  onSwitchGroupBy: (next: WorkBoardGroupBy) => void;
  readOnly?: boolean;
}

const StatusPillIcon: React.FC<{ statusKey: string }> = ({ statusKey }) => {
  switch (statusKey) {
    case 'DONE':
      return <CheckCircle2 className="w-3 h-3 shrink-0" />;
    case 'WAITING':
      return <Hourglass className="w-3 h-3 shrink-0" />;
    case 'IN_PROGRESS':
      return <span className="w-2.5 h-2.5 rounded-full border-2 border-white shrink-0" />;
    case 'IN_REVIEW':
      return <Eye className="w-3 h-3 shrink-0" />;
    default:
      return <Circle className="w-2.5 h-2.5 shrink-0" />;
  }
};

interface CardContentProps {
  dir: 'ltr' | 'rtl';
  task: LifeTask;
  projects: LifeProject[];
  project?: LifeProject;
  workstream?: Workstream;
  blockedCount: number;
  cardFields: WorkBoardCardFields;
  defaultExpandSubtasks: boolean;
  isFocused: boolean;
  elapsedSeconds: number;
  onSelectTask: (taskId: string) => void;
  onPatchTask: (taskId: string, patch: Partial<LifeTask>, promptWaiting?: boolean) => Promise<void>;
  onDuplicateTask: (taskId: string) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onToggleSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  onToggleFocus: (taskId: string) => Promise<void>;
  isOverlay?: boolean;
}

const KanbanCardBody: React.FC<CardContentProps> = ({
  dir,
  task,
  projects,
  project,
  workstream,
  blockedCount,
  cardFields,
  defaultExpandSubtasks,
  isFocused,
  elapsedSeconds,
  onSelectTask,
  onPatchTask,
  onDuplicateTask,
  onDeleteTask,
  onToggleSubtask,
  onToggleFocus,
  isOverlay = false,
}) => {
  const [subtasksExpanded, setSubtasksExpanded] = useState(defaultExpandSubtasks);
  const [priorityOpen, setPriorityOpen] = useState(false);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);

  useEffect(() => {
    setSubtasksExpanded(defaultExpandSubtasks);
  }, [defaultExpandSubtasks]);

  const coverAttachment = useMemo(() => {
    const list = task.attachments ?? [];
    return list.find((a) => a.isCover && isImageMimeType(a.mimeType)) ?? null;
  }, [task.attachments]);

  useEffect(() => {
    if (!cardFields.showCover || !coverAttachment) {
      setCoverUrl(null);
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

  const showAnyFooter =
    cardFields.showDates ||
    cardFields.showPriority ||
    clStats.total > 0 ||
    attachmentCount > 0 ||
    (cardFields.showTags && tags.length > 0) ||
    cardFields.showTime;

  return (
    <div
      className={`group/card relative rounded-lg border transition-all overflow-hidden ${
        isOverlay
          ? 'border-[var(--cu-accent)] bg-[var(--cu-bg-elevated)] shadow-lg rotate-[1.2deg] cursor-grabbing'
          : isFocused
          ? 'border-[var(--cu-status-done)]/60 bg-[var(--cu-bg-surface)] shadow-[var(--cu-shadow-card)]'
          : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:border-[var(--cu-border-strong)] shadow-[var(--cu-shadow-card)] hover:shadow-[var(--cu-shadow-card-hover)]'
      }`}
    >
      {/* Cover Image Banner */}
      {cardFields.showCover && coverUrl && (
        <div className="w-full h-28 bg-[var(--cu-bg-app)] overflow-hidden">
          <img
            src={coverUrl}
            alt={coverAttachment?.name || task.title}
            className="w-full h-full object-cover"
          />
        </div>
      )}

      <div className="p-2.5 space-y-1.5 relative">
      {/* Hover Quick Actions (✓ + ⋯) */}
      {!isOverlay && (
        <div
          className="absolute top-2 end-2 flex items-center gap-0.5 opacity-0 group-hover/card:opacity-100 focus-within:opacity-100 transition-opacity bg-[var(--cu-bg-surface)]/95 rounded-lg p-0.5 border border-[var(--cu-border)] shadow-xs z-[2]"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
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

          <DropdownMenu dir={dir}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:bg-[var(--cu-bg-surface-hover)] hover:text-[var(--cu-text-primary)] cursor-pointer transition-colors"
                title="خيارات المهمة"
                aria-label="خيارات المهمة"
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onClick={() => onSelectTask(task.id)}>
                <Eye className="w-3.5 h-3.5" />
                <span>فتح التفاصيل</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => void onDuplicateTask(task.id)}>
                <Copy className="w-3.5 h-3.5" />
                <span>تكرار المهمة</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="flex items-center gap-1.5 text-[10px]">
                <Repeat2 className="w-3 h-3" />
                <span>نقل إلى مشروع</span>
              </DropdownMenuLabel>
              <div className="max-h-36 overflow-y-auto">
                {projects.map((p) => (
                  <DropdownMenuItem
                    key={p.id}
                    onClick={() =>
                      void onPatchTask(task.id, {
                        projectId: p.id,
                        workstreamId: p.workstreamId ?? task.workstreamId,
                        sourceType: 'project',
                      })
                    }
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: p.color || '#3b82f6' }}
                    />
                    <span dir="auto" className="truncate flex-1">{p.title}</span>
                    {task.projectId === p.id && <Check className="w-3 h-3 opacity-70" />}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuItem
                  onClick={() =>
                    void onPatchTask(task.id, {
                      projectId: undefined,
                      sourceType: 'manual',
                    })
                  }
                >
                  <span className="text-[var(--cu-text-muted)]">بدون مشروع</span>
                </DropdownMenuItem>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                destructive
                onClick={() => {
                  if (window.confirm(`هل أنت متأكد من حذف المهمة "${task.title}"؟`)) {
                    void onDeleteTask(task.id);
                  }
                }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>حذف المهمة</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}

      {/* Subtle Context Breadcrumb */}
      {cardFields.showContext && (workstream || project) && (
        <div className="flex items-center gap-1 text-[10px] text-[var(--cu-text-muted)] truncate pe-12">
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{ backgroundColor: project?.color || workstream?.color || '#7b68ee' }}
          />
          <span dir="auto" className="truncate">
            {workstream && project
              ? `${workstream.name} • ${project.title}`
              : project?.title || workstream?.name}
          </span>
        </div>
      )}

      {/* Title */}
      <button
        type="button"
        dir="auto"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onSelectTask(task.id);
        }}
        className={`w-full text-start text-[12.5px] font-bold leading-snug cursor-pointer hover:text-[var(--cu-accent)] transition-colors ${
          !cardFields.showContext ? 'pe-12' : ''
        } ${isDone ? 'line-through text-[var(--cu-text-muted)]' : 'text-[var(--cu-text-primary)]'}`}
      >
        {task.title}
      </button>

      {/* Blocked warning chip (⚠️ 1) + Waiting context */}
      {(blockedCount > 0 || (status === 'WAITING' && task.waitingContext?.waitingOn)) && (
        <div className="flex items-center gap-1.5 flex-wrap">
          {blockedCount > 0 && (
            <span
              className="px-1.5 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-[10px] font-bold inline-flex items-center gap-1"
              title={`محجوبة بواسطة ${blockedCount} مهام غير مكتملة`}
            >
              <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
              <span className="font-mono">{blockedCount}</span>
            </span>
          )}
          {status === 'WAITING' && task.waitingContext?.waitingOn && (
            <span className="px-1.5 py-0.5 rounded-md bg-[var(--cu-status-waiting-soft)] text-[var(--cu-status-waiting)] text-[10px] font-semibold flex items-center gap-1 truncate max-w-full">
              <Hourglass className="w-2.5 h-2.5 shrink-0" />
              <span dir="auto" className="truncate">بانتظار: {task.waitingContext.waitingOn}</span>
            </span>
          )}
        </div>
      )}

      {/* Compact Interactive Icon Row */}
      {showAnyFooter && (
        <div
          className="flex items-center justify-between gap-1.5 flex-wrap pt-0.5"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
            {/* Date Picker */}
            {cardFields.showDates && (
              <div className="inline-flex items-center">
                {isOverlay ? (
                  dateRangeLabel ? (
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-semibold ${
                        dueState === 'overdue'
                          ? 'text-red-500'
                          : dueState === 'today'
                          ? 'text-amber-500'
                          : 'text-[var(--cu-text-muted)]'
                      }`}
                    >
                      <Calendar className="w-3 h-3" />
                      <span>{dateRangeLabel}</span>
                    </span>
                  ) : null
                ) : (
                  <ClickUpDateRangePicker
                    compact
                    startDate={task.startDate}
                    dueDate={task.dueDate}
                    dueState={dueState}
                    onChange={({ startDate, dueDate }) =>
                      void onPatchTask(task.id, { startDate, dueDate })
                    }
                    ariaLabel="Dates"
                  />
                )}
              </div>
            )}

            {/* Checklist counter */}
            {clStats.total > 0 && (
              <span
                className={`h-5 px-1.5 rounded-md inline-flex items-center gap-1 text-[10.5px] font-medium tabular-nums ${
                  clStats.open === 0
                    ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                    : 'bg-black/[0.04] dark:bg-white/[0.06] text-[var(--cu-text-muted)]'
                }`}
                title="Checklist items"
              >
                <CheckSquare className="w-3 h-3" strokeWidth={1.75} />
                <span>
                  {clStats.completed}/{clStats.total}
                </span>
              </span>
            )}

            {/* Attachment counter */}
            {attachmentCount > 0 && (
              <span
                className="h-5 px-1.5 rounded-md bg-black/[0.04] dark:bg-white/[0.06] text-[var(--cu-text-muted)] inline-flex items-center gap-1 text-[10.5px] font-medium tabular-nums"
                title="Attachments"
              >
                <Paperclip className="w-3 h-3" strokeWidth={1.75} />
                <span>{attachmentCount}</span>
              </span>
            )}

            {/* Priority Flag Popover */}
            {cardFields.showPriority &&
              (isOverlay ? (
                <span className="inline-flex items-center justify-center w-6 h-6">
                  <Flag
                    className="w-3 h-3"
                    style={{ color: priorityMeta.color, fill: priorityMeta.color }}
                  />
                </span>
              ) : (
                <Popover open={priorityOpen} onOpenChange={setPriorityOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      onClick={(e) => e.stopPropagation()}
                      className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-[var(--cu-bg-app)] cursor-pointer transition-colors"
                      title={`الأولوية: ${priorityMeta.labelAr}`}
                    >
                      <Flag
                        className="w-3 h-3"
                        style={{ color: priorityMeta.color, fill: priorityMeta.color }}
                      />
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
                        className="w-full h-7 px-2 rounded-lg flex items-center gap-2 text-[11px] font-bold text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer text-start"
                      >
                        <Flag
                          className="w-3 h-3 shrink-0"
                          style={{ color: p.color, fill: p.color }}
                        />
                        <span className="flex-1">{p.labelAr}</span>
                        {task.priority === p.key && <Check className="w-3 h-3 opacity-70" />}
                      </button>
                    ))}
                  </PopoverContent>
                </Popover>
              ))}

            {/* Tags */}
            {cardFields.showTags &&
              tags.slice(0, 2).map((tag) => (
                <span
                  key={tag}
                  dir="auto"
                  className="h-5 px-1.5 rounded-md bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[10px] font-bold inline-flex items-center"
                >
                  #{tag}
                </span>
              ))}
            {cardFields.showTags && tags.length > 2 && (
              <span className="text-[10px] font-mono text-[var(--cu-text-muted)]">
                +{tags.length - 2}
              </span>
            )}
          </div>

          {/* Time & Focus Timer */}
          {cardFields.showTime && (
            <div className="flex items-center gap-1 shrink-0">
              {(trackedMins > 0 || task.estimatedMinutes) && (
                <span className="flex items-center gap-0.5 text-[10px] font-mono text-[var(--cu-text-muted)]">
                  <Clock className="w-2.5 h-2.5 shrink-0" />
                  <span>
                    {formatMinutesCompact(trackedMins)}
                    {task.estimatedMinutes ? `/${formatMinutesCompact(task.estimatedMinutes)}` : ''}
                  </span>
                </span>
              )}
              {!isOverlay && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void onToggleFocus(task.id);
                  }}
                  className={`h-5 px-1.5 rounded-md flex items-center gap-1 text-[10px] font-mono font-bold shrink-0 cursor-pointer transition-all ${
                    isFocused
                      ? 'bg-[var(--cu-status-done)] text-white'
                      : 'bg-[var(--cu-bg-app)] border border-[var(--cu-border)] text-[var(--cu-text-muted)] hover:text-[var(--cu-status-done)] hover:border-[var(--cu-status-done)]/40'
                  }`}
                  title={isFocused ? 'إيقاف جلسة التركيز' : 'بدء جلسة تركيز'}
                >
                  {isFocused ? (
                    <>
                      <Pause className="w-2.5 h-2.5" />
                      <span className="tabular-nums">{formatElapsedTimer(elapsedSeconds)}</span>
                    </>
                  ) : (
                    <Play className="w-2.5 h-2.5" />
                  )}
                </button>
              )}
            </div>
          )}
        </div>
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
};

type SortableCardProps = CardContentProps;

const SortableKanbanCard: React.FC<SortableCardProps> = (props) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: props.task.id,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.35 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className="cursor-grab active:cursor-grabbing touch-manipulation"
    >
      <KanbanCardBody {...props} />
    </div>
  );
};

interface KanbanColumnProps {
  dir: 'ltr' | 'rtl';
  group: WorkTaskGroup;
  groupBy: WorkBoardGroupBy;
  projects: LifeProject[];
  projectMap: Map<string, LifeProject>;
  workstreamMap: Map<string, Workstream>;
  taskMap: Map<string, LifeTask>;
  cardFields: WorkBoardCardFields;
  defaultExpandSubtasks: boolean;
  isCollapsed: boolean;
  isActiveDropTarget: boolean;
  onToggleCollapse: () => void;
  focusedTaskId: string | null;
  elapsedSeconds: number;
  onSelectTask: (taskId: string) => void;
  onQuickAdd: (payload: BoardQuickAddPayload) => Promise<void>;
  onPatchTask: (taskId: string, patch: Partial<LifeTask>, promptWaiting?: boolean) => Promise<void>;
  onDuplicateTask: (taskId: string) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onToggleSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  onToggleFocus: (taskId: string) => Promise<void>;
  readOnly: boolean;
}

const KanbanColumn: React.FC<KanbanColumnProps> = ({
  dir,
  group,
  groupBy,
  projects,
  projectMap,
  workstreamMap,
  taskMap,
  cardFields,
  defaultExpandSubtasks,
  isCollapsed,
  isActiveDropTarget,
  onToggleCollapse,
  focusedTaskId,
  elapsedSeconds,
  onSelectTask,
  onQuickAdd,
  onPatchTask,
  onDuplicateTask,
  onDeleteTask,
  onToggleSubtask,
  onToggleFocus,
  readOnly,
}) => {
  const { setNodeRef, isOver } = useDroppable({
    id: `col:${group.key}`,
  });

  const [isAdding, setIsAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [draftPriority, setDraftPriority] = useState<TaskPriority>('medium');
  const [draftDueDate, setDraftDueDate] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  const submitAdd = async () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    setDraft('');
    await onQuickAdd({
      title: trimmed,
      columnKey: group.key,
      priority: draftPriority,
      dueDate: draftDueDate || undefined,
    });
    setDraftDueDate('');
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const openQuickAdd = () => {
    setIsAdding(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const cyclePriority = () => {
    const order: TaskPriority[] = ['low', 'medium', 'high'];
    const idx = order.indexOf(draftPriority);
    setDraftPriority(order[(idx + 1) % order.length]);
  };

  const colBgStyle: React.CSSProperties = {
    backgroundColor: group.columnTint || 'var(--cu-bg-column)',
  };

  // Collapsed slim vertical rail
  if (isCollapsed) {
    return (
      <button
        ref={setNodeRef}
        type="button"
        onClick={onToggleCollapse}
        style={colBgStyle}
        className={`w-11 shrink-0 h-full min-h-[220px] rounded-xl border flex flex-col items-center justify-start gap-3 py-3 cursor-pointer transition-all hover:brightness-95 dark:hover:brightness-110 ${
          isOver || isActiveDropTarget
            ? 'border-[var(--cu-accent)] ring-1 ring-[var(--cu-accent)]/40'
            : 'border-[var(--cu-border)]'
        }`}
        title={`توسيع عمود ${group.label}`}
      >
        <span
          className="w-3 h-3 rounded-full shrink-0"
          style={{ backgroundColor: group.color }}
        />
        <span className="text-[11px] font-mono font-bold text-[var(--cu-text-muted)]">
          {group.tasks.length}
        </span>
        <span
          className="text-xs font-extrabold text-[var(--cu-text-primary)] whitespace-nowrap"
          style={{ writingMode: 'vertical-rl' }}
        >
          {group.label}
        </span>
      </button>
    );
  }

  const priorityMeta = CLICKUP_PRIORITY_MAP[draftPriority];

  return (
    <div
      ref={setNodeRef}
      style={colBgStyle}
      className={`w-[288px] sm:w-[300px] shrink-0 flex flex-col max-h-full rounded-xl border transition-colors ${
        isOver || isActiveDropTarget
          ? 'border-[var(--cu-accent)] ring-1 ring-[var(--cu-accent)]/40'
          : 'border-[var(--cu-border)]'
      }`}
    >
      {/* Column Header */}
      <div className="px-2.5 h-10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          {groupBy === 'status' ? (
            <span
              className="h-6 px-2.5 rounded-md text-[11px] font-extrabold text-white flex items-center gap-1.5 shrink-0 shadow-xs"
              style={{ backgroundColor: group.color }}
            >
              <StatusPillIcon statusKey={group.key} />
              <span>{group.label}</span>
            </span>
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
            onClick={onToggleCollapse}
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
          {group.tasks.map((task) => {
            const project = task.projectId ? projectMap.get(task.projectId) : undefined;
            const wsId = resolveTaskWorkstreamId(task, projectMap);
            const workstream = wsId ? workstreamMap.get(wsId) : undefined;
            const blockedCount = getBlockedByCount(task, taskMap);
            return (
              <SortableKanbanCard
                key={task.id}
                dir={dir}
                task={task}
                projects={projects}
                project={project}
                workstream={workstream}
                blockedCount={blockedCount}
                cardFields={cardFields}
                defaultExpandSubtasks={defaultExpandSubtasks}
                isFocused={focusedTaskId === task.id}
                elapsedSeconds={elapsedSeconds}
                onSelectTask={onSelectTask}
                onPatchTask={onPatchTask}
                onDuplicateTask={onDuplicateTask}
                onDeleteTask={onDeleteTask}
                onToggleSubtask={onToggleSubtask}
                onToggleFocus={onToggleFocus}
              />
            );
          })}
        </SortableContext>

        {group.tasks.length === 0 && !isAdding && (
          <div className="h-14 rounded-xl border border-dashed border-[var(--cu-border-strong)]/60 flex items-center justify-center text-[11px] text-[var(--cu-text-muted)]">
            اسحب مهمة هنا
          </div>
        )}

        {/* Enhanced Inline Quick Add */}
        {readOnly ? null : isAdding ? (
          <div className="rounded-xl border border-[var(--cu-accent)] bg-[var(--cu-bg-surface)] p-2.5 space-y-2 shadow-sm">
            <Input
              ref={inputRef}
              dir="auto"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void submitAdd();
                } else if (e.key === 'Escape') {
                  setDraft('');
                  setDraftDueDate('');
                  setIsAdding(false);
                }
              }}
              placeholder="عنوان المهمة... (Enter)"
              className="h-8 px-2 py-0 rounded-lg border-0 bg-[var(--cu-bg-app)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus-visible:ring-1"
            />
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={cyclePriority}
                  className="h-6 px-1.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] flex items-center gap-1 text-[10px] font-bold cursor-pointer hover:border-[var(--cu-border-strong)]"
                  title={`الأولوية: ${priorityMeta.labelAr} (اضغط للتغيير)`}
                >
                  <Flag
                    className="w-3 h-3"
                    style={{ color: priorityMeta.color, fill: priorityMeta.color }}
                  />
                  <span>{priorityMeta.labelAr}</span>
                </button>
                <ClickUpDateRangePicker
                  compact
                  dueDate={draftDueDate || undefined}
                  onChange={({ dueDate }) => setDraftDueDate(dueDate ?? '')}
                  ariaLabel="Due date"
                />
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setDraft('');
                    setDraftDueDate('');
                    setIsAdding(false);
                  }}
                  className="h-6 px-2 rounded-md text-[10px] font-semibold text-[var(--cu-text-muted)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => void submitAdd()}
                  className="h-6 px-2.5 rounded-md bg-[var(--cu-accent)] text-white text-[10px] font-bold cursor-pointer"
                >
                  إضافة
                </button>
              </div>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={openQuickAdd}
            className="w-full h-8 px-2.5 rounded-lg flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>إضافة مهمة</span>
          </button>
        )}
      </div>
    </div>
  );
};

export const WorkKanbanView: React.FC<WorkKanbanViewProps> = ({
  dir = 'ltr',
  groups,
  allTasks,
  groupBy,
  projects,
  workstreams,
  cardFields,
  defaultExpandSubtasks = false,
  focusedTaskId,
  elapsedSeconds,
  onSelectTask,
  onMoveTask,
  onQuickAdd,
  onPatchTask,
  onDuplicateTask,
  onDeleteTask,
  onToggleSubtask,
  onToggleFocus,
  onAddGroup,
  onSwitchGroupBy,
  readOnly = false,
}) => {
  const [collapsedCols, setCollapsedCols] = useState<Set<string>>(() => loadCollapsedCols());
  const [dragState, setDragState] = useState<{
    activeTaskId: string | null;
    overColumnKey: string | null;
    overTaskId: string | null;
  }>({ activeTaskId: null, overColumnKey: null, overTaskId: null });
  const [addGroupOpen, setAddGroupOpen] = useState(false);

  const projectMap = useMemo(() => buildProjectMap(projects), [projects]);
  const workstreamMap = useMemo(() => buildWorkstreamMap(workstreams), [workstreams]);
  const taskMap = useMemo(() => new Map(allTasks.map((t) => [t.id, t])), [allTasks]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const toggleCollapseCol = (key: string) => {
    setCollapsedCols((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      saveCollapsedCols(next);
      return next;
    });
  };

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

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    const fallbackOverCol = dragState.overColumnKey;
    const fallbackOverTask = dragState.overTaskId;
    setDragState({ activeTaskId: null, overColumnKey: null, overTaskId: null });

    if (readOnly || (!over && !fallbackOverCol)) return;

    const draggedId = String(active.id);
    const overId = over ? String(over.id) : null;
    const targetColKey = (overId ? findColumnKeyOfId(overId) : null) ?? fallbackOverCol;
    if (!targetColKey) return;

    const targetCol = groups.find((g) => g.key === targetColKey);
    if (!targetCol) return;

    const targetTaskId = overId && !overId.startsWith('col:') ? overId : fallbackOverTask;
    const overIndex = targetTaskId ? targetCol.tasks.findIndex((t) => t.id === targetTaskId) : -1;
    void onMoveTask(draggedId, targetColKey, overIndex >= 0 ? overIndex : targetCol.tasks.length);
  };

  const handleDragCancel = () => {
    setDragState({ activeTaskId: null, overColumnKey: null, overTaskId: null });
  };

  return (
    <div className="flex-1 overflow-x-auto overflow-y-hidden bg-[var(--cu-bg-app)] p-2.5 sm:p-3">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <div className="flex items-start gap-2.5 h-full min-w-max pb-2">
          {displayGroups.map((group) => (
            <KanbanColumn
              key={group.key}
              dir={dir}
              group={group}
              groupBy={groupBy}
              projects={projects}
              projectMap={projectMap}
              workstreamMap={workstreamMap}
              taskMap={taskMap}
              cardFields={cardFields}
              defaultExpandSubtasks={defaultExpandSubtasks}
              isCollapsed={collapsedCols.has(group.key)}
              isActiveDropTarget={
                dragState.activeTaskId !== null && dragState.overColumnKey === group.key
              }
              onToggleCollapse={() => toggleCollapseCol(group.key)}
              focusedTaskId={focusedTaskId}
              elapsedSeconds={elapsedSeconds}
              onSelectTask={onSelectTask}
              onQuickAdd={onQuickAdd}
              onPatchTask={onPatchTask}
              onDuplicateTask={onDuplicateTask}
              onDeleteTask={onDeleteTask}
              onToggleSubtask={onToggleSubtask}
              onToggleFocus={onToggleFocus}
              readOnly={readOnly}
            />
          ))}

          {/* "+ إضافة مجموعة" at end of board */}
          {!readOnly && <div className="w-[220px] shrink-0">
            {groupBy === 'project' || groupBy === 'workstream' ? (
              <button
                type="button"
                onClick={onAddGroup}
                className="w-full h-10 px-3 rounded-xl border border-dashed border-[var(--cu-border-strong)] hover:border-[var(--cu-accent)] hover:bg-[var(--cu-accent-soft)]/50 text-xs font-bold text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {groupBy === 'project' ? 'إضافة مشروع' : 'إضافة مساحة'}
                </span>
              </button>
            ) : (
              <Popover open={addGroupOpen} onOpenChange={setAddGroupOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="w-full h-10 px-3 rounded-xl border border-dashed border-[var(--cu-border-strong)] hover:border-[var(--cu-accent)] hover:bg-[var(--cu-accent-soft)]/50 text-xs font-bold text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة مجموعة</span>
                  </button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-60 p-1.5 space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAddGroupOpen(false);
                      onSwitchGroupBy('project');
                    }}
                    className="w-full p-2 rounded-lg flex items-center gap-2.5 text-start text-xs font-bold text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
                  >
                    <List className="w-4 h-4 text-[var(--cu-accent)]" />
                    <span>إضافة مشروع (تجميع بالمشاريع)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddGroupOpen(false);
                      onSwitchGroupBy('workstream');
                    }}
                    className="w-full p-2 rounded-lg flex items-center gap-2.5 text-start text-xs font-bold text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
                  >
                    <Layers className="w-4 h-4 text-[var(--cu-status-done)]" />
                    <span>إضافة مساحة (تجميع بالمساحات)</span>
                  </button>
                </PopoverContent>
              </Popover>
            )}
          </div>}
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
                blockedCount={getBlockedByCount(activeTask, taskMap)}
                cardFields={cardFields}
                defaultExpandSubtasks={false}
                isFocused={focusedTaskId === activeTask.id}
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
      </DndContext>
    </div>
  );
};
