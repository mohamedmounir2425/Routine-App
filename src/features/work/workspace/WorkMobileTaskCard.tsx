import React from 'react';
import {
  Flag,
  ListTree,
  MoreHorizontal,
  Pause,
  Play,
  Star,
  Sun,
  Tag,
  UserRound,
} from 'lucide-react';
import { WorkLiveElapsedTimer } from './WorkLiveElapsedTimer';
import { cn } from '../../../lib/utils';
import type { LifeTask, TaskPriority, WorkCustomFieldDef } from '../../../types';
import { CLICKUP_PRIORITY_MAP } from '../design/clickupTokens';
import { normalizeTaskStatus } from '../focus/focusEngine';
import { ClickUpDateRangePicker } from './ClickUpDateRangePicker';
import { WorkAssigneePopover, type WorkAssigneeOption } from './WorkAssigneePopover';
import { WorkCompactSelect } from './WorkCompactSelect';
import { WorkTagsPopover } from './WorkTagsPopover';
import { WorkTaskStatusSquare } from './WorkTaskCellControls';
import { WorkCustomFieldBadges } from './WorkCustomFieldBadges';
import { buildPriorityOptions } from './workTaskCellHelpers';
import type { WorkCustomStatus } from './workStatusConfig';
import {
  computeTaskAutoProgress,
  formatRelativeDueDate,
  getSubtaskStats,
} from './workWorkspaceEngine';

interface WorkMobileTaskCardProps {
  task: LifeTask;
  dir: 'ltr' | 'rtl';
  readOnly?: boolean;
  rowIndex?: number;
  wrapText?: boolean;
  showSubtaskToggle?: boolean;
  assigneeOptions: WorkAssigneeOption[];
  availableTags: string[];
  statusList?: WorkCustomStatus[];
  taskStatusOverrides?: Record<string, string>;
  onChangeTaskStatus?: (taskId: string, status: WorkCustomStatus) => Promise<void>;
  onSelectTask: (taskId: string) => void;
  onPatchTask: (taskId: string, patch: Partial<LifeTask>, promptWaiting?: boolean) => Promise<void>;
  onOpenTaskMenu?: (task: LifeTask, position: { x: number; y: number }) => void;
  onToggleExpandSubtasks?: () => void;
  isFocused?: boolean;
  activeFocusStartedAt?: string | null;
  elapsedSeconds?: number;
  onToggleFocus?: (taskId: string) => Promise<void>;
  isInDailyPlan?: boolean;
  onToggleDailyPlan?: (taskId: string) => void;
  renamingContent?: React.ReactNode;
  customFields?: WorkCustomFieldDef[];
}

/**
 * Unified ClickUp Board-style compact mobile task card shared between List and Table views.
 * Every metadata chip shares exact h-[26px] height, hairline border, and crisp radius.
 */
export const WorkMobileTaskCard: React.FC<WorkMobileTaskCardProps> = React.memo(({
  task,
  dir,
  readOnly = false,
  rowIndex,
  wrapText = false,
  showSubtaskToggle = false,
  assigneeOptions,
  availableTags,
  statusList,
  taskStatusOverrides,
  onChangeTaskStatus,
  onSelectTask,
  onPatchTask,
  onOpenTaskMenu,
  onToggleExpandSubtasks,
  isFocused = false,
  activeFocusStartedAt = null,
  elapsedSeconds = 0,
  onToggleFocus,
  isInDailyPlan = false,
  onToggleDailyPlan,
  renamingContent,
  customFields = [],
}) => {
  const isRtl = dir === 'rtl';
  const isDone = normalizeTaskStatus(task) === 'DONE';
  const relDue = formatRelativeDueDate(task.dueDate, dir, isDone);
  const subStats = getSubtaskStats(task);
  const autoProg = computeTaskAutoProgress(task);
  const pMeta = task.priority ? CLICKUP_PRIORITY_MAP[task.priority] : null;
  const hasExplicitPriority = Boolean(pMeta && task.priority !== 'medium');
  const assigneeMeta = task.assignedUserId
    ? assigneeOptions.find((o) => o.id === task.assignedUserId)
    : undefined;
  const taskTags = task.tags ?? [];
  const priorityOptions = buildPriorityOptions(dir);

  return (
    <div
      dir={dir}
      onContextMenu={(e) => {
        if (!onOpenTaskMenu) return;
        e.preventDefault();
        onOpenTaskMenu(task, { x: e.clientX, y: e.clientY });
      }}
      className={cn(
        'px-2.5 py-2 rounded-[var(--cu-radius-md)] border shadow-[var(--cu-shadow-card)] transition-colors space-y-2',
        isFocused
          ? 'border-rose-500/45 bg-rose-50/40 dark:bg-rose-500/[0.06]'
          : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] active:bg-[var(--cu-bg-surface-hover)]'
      )}
    >
      {/* Row 1: Solid Status Square + optional #index + Title (sticks right next to checkbox) + Menu */}
      <div className="flex items-start gap-1.5 min-w-0">
        <WorkTaskStatusSquare
          task={task}
          dir={dir}
          readOnly={readOnly}
          statusList={statusList}
          taskStatusOverrides={taskStatusOverrides}
          onChangeTaskStatus={onChangeTaskStatus}
          onPatchTask={onPatchTask}
        />

        {renamingContent ? (
          <div className="flex-1 min-w-0">{renamingContent}</div>
        ) : (
          <button
            type="button"
            onClick={() => onSelectTask(task.id)}
            className={cn(
              'flex-1 min-w-0 flex items-start justify-start text-start text-[13px] font-bold leading-snug pt-0.5 cursor-pointer',
              isDone ? 'line-through text-[var(--cu-text-muted)]' : 'text-[var(--cu-text-primary)]'
            )}
          >
            <span
              dir="auto"
              className={cn('min-w-0', wrapText ? 'whitespace-normal break-words' : 'line-clamp-2 break-words')}
            >
              {task.title}
            </span>
          </button>
        )}

        <div className="flex items-center gap-0.5 shrink-0 -me-1">
          {typeof rowIndex === 'number' && (
            <span className="text-[10px] font-mono tabular-nums text-[var(--cu-text-muted)] px-1">
              #{rowIndex}
            </span>
          )}
          {onToggleDailyPlan && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleDailyPlan(task.id);
              }}
              aria-label={
                isInDailyPlan
                  ? isRtl ? 'إزالة من قائمة اليوم' : "Remove from Today's List"
                  : isRtl ? 'إضافة لقائمة اليوم' : "Add to Today's List"
              }
              title={
                isInDailyPlan
                  ? isRtl ? 'إزالة من قائمة اليوم' : "Remove from Today's List"
                  : isRtl ? 'إضافة لقائمة اليوم' : "Add to Today's List"
              }
              className={cn(
                'w-7 h-7 rounded-md flex items-center justify-center shrink-0 cursor-pointer transition-colors',
                isInDailyPlan
                  ? 'text-amber-500 bg-amber-500/12'
                  : 'text-[var(--cu-text-muted)] active:bg-[var(--cu-bg-surface-hover)]'
              )}
            >
              <Sun className="w-3.5 h-3.5" />
            </button>
          )}
          {task.isFavorite && (
            <Star className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0" />
          )}
          {onOpenTaskMenu && (
            <button
              type="button"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                onOpenTaskMenu(task, { x: rect.left, y: rect.bottom + 4 });
              }}
              aria-label={isRtl ? 'خيارات المهمة' : 'Task options'}
              className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 text-[var(--cu-text-muted)] active:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Row 2: Single crisp ClickUp Board-style h-[26px] chip row */}
      <div className="flex flex-wrap items-center gap-1.5 ps-8">
        <div onClick={(e) => e.stopPropagation()} className="shrink-0">
          <WorkAssigneePopover
            dir={dir}
            mode="single"
            value={task.assignedUserId}
            options={assigneeOptions}
            disabled={readOnly}
            onChange={(nextId) => void onPatchTask(task.id, { assignedUserId: nextId })}
            className={cn(
              'h-[26px] rounded-[var(--cu-radius-sm)] border flex items-center justify-center transition-colors',
              assigneeMeta
                ? 'w-[26px] rounded-full border-transparent bg-[#4e5669] text-white'
                : 'w-[26px] border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-muted)]'
            )}
            renderTrigger={() =>
              assigneeMeta ? (
                <span className="text-[9.5px] font-bold">{assigneeMeta.initials}</span>
              ) : (
                <UserRound className="w-3.5 h-3.5" strokeWidth={1.75} />
              )
            }
          />
        </div>

        <div onClick={(e) => e.stopPropagation()} className="shrink-0">
          <ClickUpDateRangePicker
            dir={dir}
            compact
            disabled={readOnly}
            startDate={task.startDate}
            dueDate={task.dueDate}
            displayLabel={relDue.label || undefined}
            onChange={({ startDate, dueDate }) =>
              void onPatchTask(task.id, { startDate, dueDate })
            }
            ariaLabel={isRtl ? 'التاريخ' : 'Dates'}
            className={cn(
              'h-[26px] min-h-0 rounded-[var(--cu-radius-sm)] border text-[11px] font-semibold tabular-nums',
              relDue.label ? 'px-1.5 w-auto' : 'w-[26px] px-0 justify-center',
              relDue.tone === 'overdue'
                ? 'border-danger-border bg-danger-soft text-danger-text'
                : relDue.tone === 'today'
                ? 'border-warning-border bg-warning-soft text-warning-text'
                : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)]'
            )}
          />
        </div>

        <div onClick={(e) => e.stopPropagation()} className="shrink-0">
          <WorkCompactSelect
            dir={dir}
            value={task.priority}
            disabled={readOnly}
            onChange={(val) =>
              val && void onPatchTask(task.id, { priority: val as TaskPriority })
            }
            options={priorityOptions}
            searchable={false}
            menuWidth={160}
            ariaLabel={isRtl ? 'الأولوية' : 'Priority'}
            className={cn(
              'h-[26px] rounded-[var(--cu-radius-sm)] border bg-[var(--cu-bg-surface)] border-[var(--cu-border)] flex items-center justify-center gap-1',
              hasExplicitPriority ? 'w-auto px-1.5' : 'w-[26px] px-0'
            )}
            renderTrigger={() => (
              <>
                <Flag
                  className="w-3.5 h-3.5 shrink-0"
                  strokeWidth={1.75}
                  style={pMeta ? { color: pMeta.color, fill: pMeta.color } : undefined}
                />
                {hasExplicitPriority && pMeta && (
                  <span className="text-[10.5px] font-semibold text-[var(--cu-text-primary)]">
                    {isRtl ? pMeta.labelAr : pMeta.labelEn}
                  </span>
                )}
              </>
            )}
          />
        </div>

        <div onClick={(e) => e.stopPropagation()} className="shrink-0">
          <WorkTagsPopover
            dir={dir}
            value={taskTags}
            availableTags={availableTags}
            disabled={readOnly}
            onChange={(nextTags) =>
              void onPatchTask(task.id, {
                tags: nextTags.length > 0 ? nextTags : undefined,
              })
            }
            placeholder=""
            ariaLabel={isRtl ? 'الوسوم' : 'Tags'}
            renderTrigger={({ tags }) =>
              tags.length === 0 ? (
                <span className="w-[26px] h-[26px] rounded-[var(--cu-radius-sm)] border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-muted)] inline-flex items-center justify-center shrink-0">
                  <Tag className="w-3.5 h-3.5" strokeWidth={1.75} />
                </span>
              ) : (
                <span className="h-[26px] px-1.5 rounded-[var(--cu-radius-sm)] border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] inline-flex items-center gap-1 max-w-full">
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
        </div>

        {showSubtaskToggle && subStats.total > 0 && onToggleExpandSubtasks && (
          <button
            type="button"
            onClick={onToggleExpandSubtasks}
            className="h-[26px] px-1.5 rounded-[var(--cu-radius-sm)] border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[10.5px] font-mono tabular-nums inline-flex items-center gap-1 text-[var(--cu-text-secondary)] cursor-pointer shrink-0"
          >
            <ListTree className="w-3 h-3" />
            <span>
              {subStats.completed}/{subStats.total}
            </span>
          </button>
        )}

        {!onToggleFocus && autoProg.total > 0 && (
          <span className="ms-auto h-[26px] px-1.5 rounded-[var(--cu-radius-sm)] border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[10.5px] font-mono tabular-nums inline-flex items-center text-[var(--cu-text-muted)] shrink-0">
            {autoProg.percent}%
          </span>
        )}

        {onToggleFocus && (
          <button
            type="button"
            onClick={() => void onToggleFocus(task.id)}
            className={cn(
              'ms-auto h-[26px] rounded-full border inline-flex items-center justify-center gap-1.5 text-[11px] font-mono font-extrabold tracking-tight cursor-pointer shrink-0 transition-all',
              isFocused
                ? 'ps-2 pe-1 bg-rose-50 dark:bg-rose-500/15 border-rose-500/45 text-rose-600 dark:text-rose-300 shadow-[0_0_0_2px_rgba(244,63,94,0.1)]'
                : 'w-[26px] rounded-[var(--cu-radius-sm)] bg-[var(--cu-bg-surface)] border-[var(--cu-border)] text-[var(--cu-text-muted)]'
            )}
            aria-label={isFocused ? 'Pause focus' : 'Start focus'}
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
              <Play className="w-3 h-3" />
            )}
          </button>
        )}
      </div>

      {/* Custom Field Badges (money, live fx formulas, dropdown, checked, phone/link) */}
      {customFields.length > 0 && (
        <WorkCustomFieldBadges
          task={task}
          fields={customFields}
          dir={dir}
          maxVisible={3}
          compact
        />
      )}
    </div>
  );
});
WorkMobileTaskCard.displayName = 'WorkMobileTaskCard';
