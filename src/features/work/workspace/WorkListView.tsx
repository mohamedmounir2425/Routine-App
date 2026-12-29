import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Hourglass,
  ListTree,
  Paperclip,
  Pause,
  Play,
  Plus,
  Star,
  Trash2,
} from 'lucide-react';
import { Input } from '../../../components/ui/input';
import { ClickUpDateRangePicker } from './ClickUpDateRangePicker';
import type { LifeProject, LifeTask, TaskPriority, TaskStatus, Workstream } from '../../../types';
import {
  CLICKUP_PRIORITIES,
  CLICKUP_PRIORITY_MAP,
  CLICKUP_STATUSES,
  CLICKUP_STATUS_MAP,
  computeBillableAmount,
  formatCurrencyCompact,
  formatElapsedTimer,
  formatMinutesCompact,
  getEffectiveHourlyRate,
  getTaskDueState,
} from '../design/clickupTokens';
import { normalizeTaskStatus } from '../focus/focusEngine';
import {
  buildProjectMap,
  buildWorkstreamMap,
  getChecklistStats,
  getSubtaskStats,
  getTaskTrackedMinutes,
  resolveTaskWorkstreamId,
  type WorkListGroupBy,
  type WorkTaskGroup,
} from './workWorkspaceEngine';

interface WorkListViewProps {
  dir?: 'ltr' | 'rtl';
  groups: WorkTaskGroup[];
  groupBy: WorkListGroupBy;
  projects: LifeProject[];
  workstreams: Workstream[];
  focusedTaskId: string | null;
  elapsedSeconds: number;
  onSelectTask: (taskId: string) => void;
  onPatchTask: (taskId: string, patch: Partial<LifeTask>, promptWaiting?: boolean) => Promise<void>;
  onQuickAdd: (title: string, groupKey: string) => Promise<void>;
  onToggleFocus: (taskId: string) => Promise<void>;
  onAddSubtask: (taskId: string, title: string) => Promise<void>;
  onToggleSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  onDeleteSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  readOnly?: boolean;
}

const QuickAddRow: React.FC<{
  dir: 'ltr' | 'rtl';
  groupKey: string;
  onQuickAdd: (title: string, groupKey: string) => Promise<void>;
}> = ({ dir, groupKey, onQuickAdd }) => {
  const [value, setValue] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const submit = async () => {
    const trimmed = value.trim();
    if (!trimmed) return;
    setValue('');
    await onQuickAdd(trimmed, groupKey);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  if (!isEditing) {
    return (
      <button
        type="button"
        onClick={() => {
          setIsEditing(true);
          requestAnimationFrame(() => inputRef.current?.focus());
        }}
        className="w-full h-[36px] px-3 ps-10 flex items-center gap-1.5 text-[11px] font-semibold text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] border-b border-[var(--cu-border)] cursor-pointer transition-colors text-start"
      >
        <Plus className="w-3.5 h-3.5" />
        <span>إضافة مهمة...</span>
      </button>
    );
  }

  return (
    <div className="h-[36px] px-3 ps-9 flex items-center gap-2 bg-[var(--cu-bg-surface)] border-b border-[var(--cu-accent)]/60">
      <Plus className="w-3.5 h-3.5 text-[var(--cu-accent)] shrink-0" />
      <input
        ref={inputRef}
        type="text"
        dir="auto"
        data-dir={dir}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="اكتب اسم المهمة واضغط Enter..."
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault();
            void submit();
          } else if (e.key === 'Escape') {
            setValue('');
            setIsEditing(false);
          }
        }}
        onBlur={() => {
          if (!value.trim()) setIsEditing(false);
        }}
        className="flex-1 h-7 bg-transparent text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none"
      />
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => void submit()}
        className="h-6 px-2.5 rounded bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-[10px] font-bold cursor-pointer"
      >
        حفظ
      </button>
    </div>
  );
};

export const WorkListView: React.FC<WorkListViewProps> = ({
  dir = 'ltr',
  groups,
  groupBy,
  projects,
  workstreams,
  focusedTaskId,
  elapsedSeconds,
  onSelectTask,
  onPatchTask,
  onQuickAdd,
  onToggleFocus,
  onAddSubtask,
  onToggleSubtask,
  onDeleteSubtask,
  readOnly = false,
}) => {
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => new Set());
  const [expandedTaskIds, setExpandedTaskIds] = useState<Set<string>>(() => new Set());
  const [subtaskDrafts, setSubtaskDrafts] = useState<Record<string, string>>({});

  // Inline popovers
  const [openStatusMenuTaskId, setOpenStatusMenuTaskId] = useState<string | null>(null);
  const [openPriorityMenuTaskId, setOpenPriorityMenuTaskId] = useState<string | null>(null);
  const [editingEstimateTaskId, setEditingEstimateTaskId] = useState<string | null>(null);
  const [estimateDraft, setEstimateDraft] = useState('');

  const projectMap = useMemo(() => buildProjectMap(projects), [projects]);
  const workstreamMap = useMemo(() => buildWorkstreamMap(workstreams), [workstreams]);

  const toggleGroup = (key: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleTaskExpand = (taskId: string) => {
    setExpandedTaskIds((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  };

  const closeAllMenus = () => {
    setOpenStatusMenuTaskId(null);
    setOpenPriorityMenuTaskId(null);
  };

  const handleStatusChange = async (task: LifeTask, nextStatus: TaskStatus) => {
    closeAllMenus();
    const prevStatus = normalizeTaskStatus(task);
    await onPatchTask(
      task.id,
      {
        status: nextStatus,
        isCompleted: nextStatus === 'DONE',
        completedAt: nextStatus === 'DONE' ? task.completedAt || new Date().toISOString() : undefined,
      },
      nextStatus === 'WAITING' && prevStatus !== 'WAITING'
    );
  };

  const handlePriorityChange = async (taskId: string, priority: TaskPriority) => {
    closeAllMenus();
    await onPatchTask(taskId, { priority });
  };

  const handleEstimateCommit = async (taskId: string) => {
    setEditingEstimateTaskId(null);
    const trimmed = estimateDraft.trim();
    if (!trimmed) {
      await onPatchTask(taskId, { estimatedMinutes: undefined });
      return;
    }
    const parsed = Math.max(0, Math.round(Number(trimmed)));
    if (Number.isFinite(parsed)) {
      await onPatchTask(taskId, { estimatedMinutes: parsed > 0 ? parsed : undefined });
    }
  };

  return (
    <div
      className="flex-1 overflow-y-auto bg-[var(--cu-bg-app)] p-2 sm:p-3 space-y-4"
      onClick={() => {
        if (openStatusMenuTaskId || openPriorityMenuTaskId) closeAllMenus();
      }}
    >
      {groups.map((group) => {
        const isCollapsed = collapsedGroups.has(group.key);
        const showFooter = group.totalEstimatedMinutes > 0 || group.totalTrackedMinutes > 0;

        return (
          <section
            key={group.key}
            className="rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] overflow-visible"
          >
            {/* Group Header */}
            <div className="h-9 px-2.5 flex items-center justify-between gap-2 border-b border-[var(--cu-border)] bg-[var(--cu-bg-surface)] rounded-t-lg">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.key)}
                  className="w-5 h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer shrink-0"
                  aria-label={isCollapsed ? 'توسيع المجموعة' : 'طي المجموعة'}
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

                {/* Status solid badge (ClickUp signature) */}
                {groupBy === 'status' ? (
                  <span
                    className="h-5 px-2 rounded-[4px] text-[10px] font-extrabold text-white tracking-wide flex items-center shrink-0"
                    style={{ backgroundColor: group.color }}
                  >
                    {group.label}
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

                <span className="text-[11px] font-mono text-[var(--cu-text-muted)] px-1">
                  {group.tasks.length}
                </span>
              </div>

              {/* Column Headers (desktop) */}
              {!isCollapsed && (
                <div className="hidden md:grid grid-cols-[84px_122px_118px_132px] gap-2 text-[10px] font-bold text-[var(--cu-text-muted)] pe-2 shrink-0 text-center">
                  <span>الأولوية</span>
                  <span>التاريخ</span>
                  <span>الوقت</span>
                  <span>المشروع</span>
                </div>
              )}
            </div>

            {/* Rows */}
            {!isCollapsed && (
              <div>
                {group.tasks.map((task) => {
                  const status = normalizeTaskStatus(task);
                  const statusMeta = CLICKUP_STATUS_MAP[status];
                  const priorityMeta = CLICKUP_PRIORITY_MAP[task.priority || 'medium'];
                  const isFocused = focusedTaskId === task.id;
                  const isDone = status === 'DONE';
                  const dueState = getTaskDueState(task.dueDate, isDone);
                  const subStats = getSubtaskStats(task);
                  const isExpanded = expandedTaskIds.has(task.id);
                  const trackedMins = getTaskTrackedMinutes(task);
                  const project = task.projectId ? projectMap.get(task.projectId) : undefined;
                  const wsId = resolveTaskWorkstreamId(task, projectMap);
                  const ws = wsId ? workstreamMap.get(wsId) : undefined;
                  const rateInfo = getEffectiveHourlyRate(task, projectMap, workstreamMap);
                  const billable =
                    rateInfo && trackedMins > 0
                      ? computeBillableAmount(trackedMins, rateInfo.rate)
                      : 0;

                  return (
                    <div key={task.id}>
                      {/* Compact 36px Task Row */}
                      <div
                        className={`group min-h-[36px] px-2.5 flex flex-wrap md:flex-nowrap items-center justify-between gap-2 border-b border-[var(--cu-border)] transition-colors ${
                          isFocused
                            ? 'bg-[var(--cu-status-done-soft)]/50'
                            : 'hover:bg-[var(--cu-bg-surface-hover)]'
                        }`}
                      >
                        {/* Primary Cell: expand chevron + status square + title + focus play */}
                        <div className="flex items-center gap-1.5 min-w-0 flex-1 py-1">
                          {/* Subtask expand button */}
                          <button
                            type="button"
                            onClick={() => toggleTaskExpand(task.id)}
                            className={`w-4 h-4 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] shrink-0 cursor-pointer transition-opacity ${
                              subStats.total > 0 || isExpanded
                                ? 'opacity-100'
                                : 'opacity-0 group-hover:opacity-60'
                            }`}
                            title="المهام الفرعية"
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-3 h-3" />
                            ) : dir === 'ltr' ? (
                              <ChevronRight className="w-3 h-3" />
                            ) : (
                              <ChevronLeft className="w-3 h-3" />
                            )}
                          </button>

                          {/* Status Square Popover Trigger */}
                          <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenPriorityMenuTaskId(null);
                                setOpenStatusMenuTaskId(
                                  openStatusMenuTaskId === task.id ? null : task.id
                                );
                              }}
                              className="w-4 h-4 rounded-[4px] flex items-center justify-center cursor-pointer transition-transform hover:scale-110"
                              style={{
                                backgroundColor: isDone ? statusMeta.color : 'transparent',
                                border: `2px solid ${statusMeta.color}`,
                              }}
                              title={`الحالة: ${statusMeta.labelAr}`}
                            >
                              {isDone && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
                              {!isDone && status === 'IN_PROGRESS' && (
                                <span
                                  className="w-1.5 h-1.5 rounded-[1px]"
                                  style={{ backgroundColor: statusMeta.color }}
                                />
                              )}
                            </button>

                            {openStatusMenuTaskId === task.id && (
                              <div className="absolute top-6 start-0 z-[var(--z-popover)] w-40 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-[var(--cu-shadow-popover)] p-1 space-y-0.5">
                                {CLICKUP_STATUSES.map((s) => (
                                  <button
                                    key={s.key}
                                    type="button"
                                    onClick={() => void handleStatusChange(task, s.key)}
                                    className="w-full h-7 px-2 rounded flex items-center gap-2 text-[11px] font-bold text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer text-start"
                                  >
                                    <span
                                      className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                                      style={{ backgroundColor: s.color }}
                                    />
                                    <span className="flex-1 truncate">{s.labelAr}</span>
                                    {status === s.key && <Check className="w-3 h-3 opacity-70" />}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Task Title */}
                          <button
                            type="button"
                            dir="auto"
                            onClick={() => onSelectTask(task.id)}
                            className={`text-xs font-semibold text-start truncate cursor-pointer hover:text-[var(--cu-accent)] transition-colors ${
                              isDone
                                ? 'line-through text-[var(--cu-text-muted)]'
                                : 'text-[var(--cu-text-primary)]'
                            }`}
                          >
                            {task.title}
                          </button>

                          {/* Subtasks mini counter */}
                          {subStats.total > 0 && (
                            <button
                              type="button"
                              onClick={() => toggleTaskExpand(task.id)}
                              className="px-1.5 py-0.5 rounded-md text-[10.5px] tabular-nums text-[var(--cu-text-muted)] bg-[var(--cu-bg-app)] border border-[var(--cu-border)] flex items-center gap-0.5 shrink-0 cursor-pointer hover:border-[var(--cu-border-strong)]"
                              title="Subtasks"
                            >
                              <ListTree className="w-2.5 h-2.5" strokeWidth={1.75} />
                              <span>
                                {subStats.completed}/{subStats.total}
                              </span>
                            </button>
                          )}

                          {/* Checklist mini counter */}
                          {(() => {
                            const clStats = getChecklistStats(task);
                            return clStats.total > 0 ? (
                              <span
                                className="px-1.5 py-0.5 rounded-md text-[10.5px] tabular-nums text-[var(--cu-text-muted)] bg-[var(--cu-bg-app)] border border-[var(--cu-border)] flex items-center gap-0.5 shrink-0"
                                title="Checklists"
                              >
                                <CheckSquare className="w-2.5 h-2.5" strokeWidth={1.75} />
                                <span>
                                  {clStats.completed}/{clStats.total}
                                </span>
                              </span>
                            ) : null;
                          })()}

                          {/* Attachments mini counter */}
                          {(task.attachments ?? []).length > 0 && (
                            <span
                              className="px-1.5 py-0.5 rounded-md text-[10.5px] tabular-nums text-[var(--cu-text-muted)] bg-[var(--cu-bg-app)] border border-[var(--cu-border)] flex items-center gap-0.5 shrink-0"
                              title="Attachments"
                            >
                              <Paperclip className="w-2.5 h-2.5" strokeWidth={1.75} />
                              <span>{(task.attachments ?? []).length}</span>
                            </span>
                          )}

                          {/* Waiting context micro pill */}
                          {status === 'WAITING' && task.waitingContext?.waitingOn && (
                            <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-semibold bg-[var(--cu-status-waiting-soft)] text-[var(--cu-status-waiting)] truncate max-w-[140px] shrink-0">
                              <Hourglass className="w-2.5 h-2.5 shrink-0" />
                              <span dir="auto" className="truncate">{task.waitingContext.waitingOn}</span>
                            </span>
                          )}

                          {/* Inline Favorite Star toggle */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void onPatchTask(task.id, { isFavorite: !task.isFavorite });
                            }}
                            aria-label={task.isFavorite ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                            aria-pressed={Boolean(task.isFavorite)}
                            className={`w-5 h-5 rounded flex items-center justify-center shrink-0 cursor-pointer transition-all ${
                              task.isFavorite
                                ? 'text-amber-400 opacity-100'
                                : 'opacity-0 group-hover:opacity-70 text-[var(--cu-text-muted)] hover:text-amber-400'
                            }`}
                            title={task.isFavorite ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                          >
                            <Star
                              className={`w-3 h-3 ${task.isFavorite ? 'fill-amber-400' : ''}`}
                            />
                          </button>

                          {/* Inline Focus Timer trigger */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void onToggleFocus(task.id);
                            }}
                            className={`ms-1 h-5 px-1.5 rounded flex items-center gap-1 text-[10px] font-mono font-bold shrink-0 cursor-pointer transition-all ${
                              isFocused
                                ? 'bg-[var(--cu-status-done)] text-white opacity-100'
                                : 'opacity-0 group-hover:opacity-100 bg-[var(--cu-bg-app)] border border-[var(--cu-border)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-status-done)] hover:border-[var(--cu-status-done)]/40'
                            }`}
                            title={isFocused ? 'إيقاف مؤقت' : 'بدء جلسة تركيز'}
                          >
                            {isFocused ? (
                              <>
                                <Pause className="w-2.5 h-2.5" />
                                <span className="tabular-nums">
                                  {formatElapsedTimer(elapsedSeconds)}
                                </span>
                              </>
                            ) : (
                              <Play className="w-2.5 h-2.5" />
                            )}
                          </button>
                        </div>

                        {/* Secondary Metadata Columns */}
                        <div className="flex md:grid md:grid-cols-[84px_122px_118px_132px] items-center gap-2 shrink-0 text-[11px] pb-1 md:pb-0">
                          {/* Priority Flag Cell */}
                          <div
                            className="relative flex items-center justify-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setOpenStatusMenuTaskId(null);
                                setOpenPriorityMenuTaskId(
                                  openPriorityMenuTaskId === task.id ? null : task.id
                                );
                              }}
                              className="h-6 px-2 rounded flex items-center gap-1 hover:bg-[var(--cu-bg-app)] cursor-pointer transition-colors"
                              title={`الأولوية: ${priorityMeta.labelAr}`}
                            >
                              <Flag
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: priorityMeta.color, fill: priorityMeta.color }}
                              />
                              <span className="hidden lg:inline text-[10px] font-semibold text-[var(--cu-text-secondary)]">
                                {priorityMeta.labelAr}
                              </span>
                            </button>

                            {openPriorityMenuTaskId === task.id && (
                              <div className="absolute top-7 end-0 z-[var(--z-popover)] w-32 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-[var(--cu-shadow-popover)] p-1 space-y-0.5">
                                {CLICKUP_PRIORITIES.map((p) => (
                                  <button
                                    key={p.key}
                                    type="button"
                                    onClick={() => void handlePriorityChange(task.id, p.key)}
                                    className="w-full h-7 px-2 rounded flex items-center gap-2 text-[11px] font-bold text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer text-start"
                                  >
                                    <Flag
                                      className="w-3 h-3 shrink-0"
                                      style={{ color: p.color, fill: p.color }}
                                    />
                                    <span className="flex-1">{p.labelAr}</span>
                                    {task.priority === p.key && <Check className="w-3 h-3 opacity-70" />}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Unified Date Range Picker Cell */}
                          <div className="flex items-center justify-center min-w-[104px] md:min-w-0">
                            <ClickUpDateRangePicker
                              compact
                              startDate={task.startDate}
                              dueDate={task.dueDate}
                              dueState={dueState}
                              disabled={readOnly}
                              onChange={({ startDate, dueDate }) =>
                                void onPatchTask(task.id, { startDate, dueDate })
                              }
                              ariaLabel="Dates"
                            />
                          </div>

                          {/* Time Tracked / Estimated Cell */}
                          <div className="flex items-center justify-center">
                            {editingEstimateTaskId === task.id ? (
                              <Input
                                type="number"
                                min={0}
                                autoFocus
                                value={estimateDraft}
                                onChange={(e) => setEstimateDraft(e.target.value)}
                                onBlur={() => void handleEstimateCommit(task.id)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') void handleEstimateCommit(task.id);
                                  if (e.key === 'Escape') setEditingEstimateTaskId(null);
                                }}
                                placeholder="دقائق"
                                className="h-6 w-20 px-1.5 py-0 rounded border-[var(--cu-accent)] bg-[var(--cu-bg-input)] text-[10px] font-mono text-[var(--cu-text-primary)]"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEstimateDraft(
                                    task.estimatedMinutes ? String(task.estimatedMinutes) : ''
                                  );
                                  setEditingEstimateTaskId(task.id);
                                }}
                                className="h-6 px-1.5 rounded flex items-center gap-1 text-[10px] font-mono text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-app)] cursor-pointer transition-colors"
                                title={
                                  billable > 0
                                    ? `التكلفة التقريبية: ${formatCurrencyCompact(billable, rateInfo?.currency)}`
                                    : 'انقر لتعديل الوقت المتوقع (بالدقائق)'
                                }
                              >
                                <Clock className="w-3 h-3 text-[var(--cu-text-muted)] shrink-0" />
                                <span>
                                  {trackedMins > 0 ? formatMinutesCompact(trackedMins) : '0د'}
                                  {task.estimatedMinutes
                                    ? ` / ${formatMinutesCompact(task.estimatedMinutes)}`
                                    : ''}
                                </span>
                              </button>
                            )}
                          </div>

                          {/* Project / Workstream Micro Pill */}
                          <div className="hidden md:flex items-center justify-center min-w-0">
                            {project ? (
                              <span
                                className="max-w-[126px] h-5 px-1.5 rounded text-[10px] font-semibold flex items-center gap-1 border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] truncate"
                                title={ws ? `${ws.name} / ${project.title}` : project.title}
                              >
                                <span
                                  className="w-1.5 h-1.5 rounded-full shrink-0"
                                  style={{ backgroundColor: project.color || ws?.color || '#3b82f6' }}
                                />
                                <span dir="auto" className="truncate">{project.title}</span>
                              </span>
                            ) : ws ? (
                              <span
                                className="max-w-[126px] h-5 px-1.5 rounded text-[10px] font-semibold flex items-center gap-1 border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] truncate"
                              >
                                <span
                                  className="w-1.5 h-1.5 rounded-full shrink-0"
                                  style={{ backgroundColor: ws.color }}
                                />
                                <span dir="auto" className="truncate">{ws.name}</span>
                              </span>
                            ) : (
                              <span className="text-[10px] text-[var(--cu-text-muted)]">—</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Subtasks Tree */}
                      {isExpanded && (
                        <div className="bg-[var(--cu-bg-app)]/55 border-b border-[var(--cu-border)] ps-8 pe-3">
                          {(task.subtasks ?? []).map((st) => (
                            <div
                              key={st.id}
                              className="group/sub h-8 flex items-center justify-between gap-2 border-s border-[var(--cu-border-strong)] ps-3 border-b border-b-[var(--cu-border)]/60 last:border-b-0"
                            >
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <button
                                  type="button"
                                  onClick={() => void onToggleSubtask(task.id, st.id)}
                                  className={`w-3.5 h-3.5 rounded-[3px] border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                                    st.isCompleted
                                      ? 'bg-[var(--cu-status-done)] border-[var(--cu-status-done)] text-white'
                                      : 'border-[var(--cu-border-strong)] hover:border-[var(--cu-accent)]'
                                  }`}
                                >
                                  {st.isCompleted && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                                </button>
                                <span
                                  dir="auto"
                                  className={`text-[11px] truncate ${
                                    st.isCompleted
                                      ? 'line-through text-[var(--cu-text-muted)]'
                                      : 'text-[var(--cu-text-secondary)]'
                                  }`}
                                >
                                  {st.title}
                                </span>
                              </div>
                              {!readOnly && (
                                <button
                                  type="button"
                                  onClick={() => void onDeleteSubtask(task.id, st.id)}
                                  className="w-5 h-5 rounded opacity-0 group-hover/sub:opacity-100 flex items-center justify-center text-[var(--cu-text-muted)] hover:text-red-400 cursor-pointer"
                                  title="حذف المهمة الفرعية"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          ))}

                          {/* Inline add subtask */}
                          {!readOnly && (
                            <div className="h-8 flex items-center gap-2 border-s border-[var(--cu-border-strong)] ps-3">
                              <Plus className="w-3 h-3 text-[var(--cu-text-muted)] shrink-0" />
                              <input
                                type="text"
                                dir="auto"
                                value={subtaskDrafts[task.id] ?? ''}
                                onChange={(e) =>
                                  setSubtaskDrafts((prev) => ({ ...prev, [task.id]: e.target.value }))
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
                                placeholder="إضافة مهمة فرعية (Enter)..."
                                className="flex-1 bg-transparent text-[11px] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none"
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Quick Add Row */}
                {!readOnly && <QuickAddRow dir={dir} groupKey={group.key} onQuickAdd={onQuickAdd} />}

                {/* Subtle Summary Footer */}
                {showFooter && (
                  <div className="h-7 px-3 flex items-center justify-end gap-3 text-[10px] font-mono text-[var(--cu-text-muted)] bg-[var(--cu-bg-app)]/40 rounded-b-lg">
                    <span>
                      المسجل: <strong className="text-[var(--cu-text-secondary)]">{formatMinutesCompact(group.totalTrackedMinutes)}</strong>
                    </span>
                    {group.totalEstimatedMinutes > 0 && (
                      <span>
                        المتوقع: <strong className="text-[var(--cu-text-secondary)]">{formatMinutesCompact(group.totalEstimatedMinutes)}</strong>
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
          </section>
        );
      })}
    </div>
  );
};
