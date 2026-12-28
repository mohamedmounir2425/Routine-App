import React, { useEffect, useRef, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  PanelRightClose,
  Plus,
} from 'lucide-react';
import { formatSmartDueDateAr } from '../../shared/gantt/ganttMath';
import {
  GANTT_ROW_HEIGHTS,
  type GanttGroupMeta,
  type GanttRow,
  type GanttVisibleColumns,
} from '../../shared/gantt/ganttTypes';
import type { LifeTask, TaskPriority, TaskStatus } from '../../types/tasks';
import {
  CalendarDatePickerControl,
  CalendarPriorityDropdown,
  CalendarStatusDropdown,
} from '../calendar/CalendarFormControls';
import {
  CAL_STATUS_MAP,
  formatEstimateCompact,
  normalizeCalStatus,
} from './ganttAdapter';

interface GanttTreePaneProps {
  width: number;
  rows: GanttRow[];
  totalHeight: number;
  visibleColumns: GanttVisibleColumns;
  todayStr: string;
  readOnly?: boolean;
  renamingTaskId: string | null;
  scrollRef: React.RefObject<HTMLDivElement>;
  onScroll: (e: React.UIEvent<HTMLDivElement>) => void;
  onResizeWidth: (width: number) => void;
  onCollapsePane: () => void;
  onToggleColumns: (patch: Partial<GanttVisibleColumns>) => void;
  onToggleGroup: (groupKey: string) => void;
  onToggleExpandTask: (taskId: string) => void;
  onOpenTask: (task: LifeTask) => void;
  onOpenGroupCreate: (group: GanttGroupMeta) => void;
  onInlineCreate: (title: string, group: GanttGroupMeta) => Promise<void> | void;
  onCommitRename: (task: LifeTask, nextTitle: string) => void;
  onCancelRename: () => void;
  onPatchTask: (task: LifeTask, patch: Partial<LifeTask>) => void;
  onToggleSubtask: (taskId: string, subtaskId: string) => void;
  onTaskContextMenu: (e: React.MouseEvent, task: LifeTask) => void;
}

export const GanttTreePane: React.FC<GanttTreePaneProps> = ({
  width,
  rows,
  totalHeight,
  visibleColumns,
  todayStr,
  readOnly,
  renamingTaskId,
  scrollRef,
  onScroll,
  onResizeWidth,
  onCollapsePane,
  onToggleColumns,
  onToggleGroup,
  onToggleExpandTask,
  onOpenTask,
  onOpenGroupCreate,
  onInlineCreate,
  onCommitRename,
  onCancelRename,
  onPatchTask,
  onToggleSubtask,
  onTaskContextMenu,
}) => {
  const [activeAddGroupKey, setActiveAddGroupKey] = useState<string | null>(null);
  const [inlineDraft, setInlineDraft] = useState('');
  const [renameDraft, setRenameDraft] = useState('');
  const [isResizing, setIsResizing] = useState(false);
  const widthRef = useRef(width);
  widthRef.current = width;

  useEffect(() => {
    if (!renamingTaskId) return;
    const found = rows.find(
      (r): r is Extract<GanttRow, { kind: 'task' }> =>
        r.kind === 'task' && r.task.id === renamingTaskId
    );
    if (found) {
      setRenameDraft(found.task.title);
    }
  }, [renamingTaskId, rows]);

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth = widthRef.current;
    setIsResizing(true);

    const onMove = (ev: PointerEvent) => {
      // In RTL, the tree pane sits on the right; dragging LEFT (ev.clientX < startX) widens it.
      const delta = startX - ev.clientX;
      const next = Math.max(200, Math.min(560, Math.round(startWidth + delta)));
      onResizeWidth(next);
    };

    const onUp = () => {
      setIsResizing(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleInlineSubmit = async (group: GanttGroupMeta) => {
    const clean = inlineDraft.trim();
    if (!clean) {
      setActiveAddGroupKey(null);
      return;
    }
    setInlineDraft('');
    setActiveAddGroupKey(null);
    await onInlineCreate(clean, group);
  };

  const showDue = visibleColumns.dueDate && width >= 240;
  const showStatus = visibleColumns.status && width >= 300;
  const showPriority = visibleColumns.priority && width >= 320;
  const showDuration = visibleColumns.duration && width >= 300;

  return (
    <div
      style={{ width }}
      className="relative flex flex-col shrink-0 min-h-0 h-full bg-[var(--cu-bg-surface)] border-e border-[var(--cu-border)] select-none"
    >
      {/* Sticky Header (exact 56px to match Timeline 2-tier header) */}
      <div
        style={{ height: GANTT_ROW_HEIGHTS.HEADER }}
        className="shrink-0 flex items-end pb-1.5 px-2.5 border-b border-[var(--cu-border)] bg-[var(--cu-gantt-header-bg)] gap-1.5"
      >
        <div className="flex-1 min-w-0 flex items-center justify-between gap-1">
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={onCollapsePane}
              title="إخفاء قائمة المهام"
              data-gantt-export-ignore="true"
              className="w-5 h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer shrink-0"
            >
              <PanelRightClose className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-extrabold text-[var(--cu-text-secondary)] truncate">
              الاسم
            </span>
          </div>
        </div>

        {showStatus && (
          <span className="w-[74px] text-[10px] font-extrabold text-[var(--cu-text-muted)] text-center shrink-0">
            الحالة
          </span>
        )}
        {showPriority && (
          <span className="w-[68px] text-[10px] font-extrabold text-[var(--cu-text-muted)] text-center shrink-0">
            الأولوية
          </span>
        )}
        {showDuration && (
          <span className="w-[46px] text-[10px] font-extrabold text-[var(--cu-text-muted)] text-center shrink-0">
            المدة
          </span>
        )}
        {showDue && (
          <span className="w-[78px] text-[10px] font-extrabold text-[var(--cu-text-muted)] text-center shrink-0">
            الاستحقاق
          </span>
        )}

        {/* Column Toggle Popover */}
        <Popover.Root modal={false}>
          <Popover.Trigger asChild>
            <button
              type="button"
              title="إظهار / إخفاء الأعمدة"
              data-gantt-export-ignore="true"
              className="w-5 h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              dir="rtl"
              align="end"
              sideOffset={6}
              className="z-[235] w-44 rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-1.5 font-['Tajawal'] focus:outline-none"
            >
              <div className="px-2 py-1 text-[10px] font-extrabold text-[var(--cu-text-muted)]">
                الأعمدة الظاهرة
              </div>
              {(
                [
                  { key: 'dueDate', label: 'الاستحقاق' },
                  { key: 'status', label: 'الحالة' },
                  { key: 'priority', label: 'الأولوية' },
                  { key: 'duration', label: 'المدة' },
                ] as const
              ).map((col) => {
                const active = visibleColumns[col.key];
                return (
                  <button
                    key={col.key}
                    type="button"
                    onClick={() => onToggleColumns({ [col.key]: !active })}
                    className="w-full h-7 px-2 rounded-lg text-[11px] font-bold flex items-center justify-between hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
                  >
                    <span>{col.label}</span>
                    {active && <Check className="w-3.5 h-3.5 text-[var(--cu-accent)]" />}
                  </button>
                );
              })}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      </div>

      {/* Synced Vertical Scroll Body */}
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <div style={{ height: Math.max(totalHeight, 120) }} className="relative w-full">
          {rows.map((row) => {
            if (row.kind === 'group') {
              const pct = row.rollup?.progressPct ?? 0;
              return (
                <div
                  key={row.rowId}
                  style={{ top: row.top, height: row.height }}
                  className="absolute inset-x-0 flex items-center justify-between gap-1.5 px-2.5 border-b border-[var(--cu-gantt-row-line)] bg-[var(--cu-bg-app)]/70 hover:bg-[var(--cu-bg-surface-hover)] transition-colors group"
                >
                  <button
                    type="button"
                    onClick={() => onToggleGroup(row.group.key)}
                    className="flex-1 min-w-0 flex items-center gap-1.5 text-start cursor-pointer"
                  >
                    {row.isCollapsed ? (
                      <ChevronLeft className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" />
                    )}
                    {row.group.icon ? (
                      <span
                        className="w-4 h-4 rounded text-[9px] flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: row.group.color }}
                      >
                        {row.group.icon}
                      </span>
                    ) : (
                      <span
                        className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                        style={{ backgroundColor: row.group.color }}
                      />
                    )}
                    <span className="text-[11px] font-extrabold text-[var(--cu-text-primary)] truncate">
                      {row.group.label}
                    </span>
                    <span className="px-1.5 py-0.2 rounded-full bg-[var(--cu-bg-surface)] border border-[var(--cu-border)] text-[9.5px] font-mono font-bold text-[var(--cu-text-muted)] shrink-0">
                      {row.tasks.length}
                    </span>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {row.tasks.length > 0 && (
                      <span className="text-[9.5px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {pct}%
                      </span>
                    )}
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => onOpenGroupCreate(row.group)}
                        title="إضافة مهمة في هذه المجموعة"
                        data-gantt-export-ignore="true"
                        className="w-5 h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] hover:bg-[var(--cu-accent-soft)] opacity-70 group-hover:opacity-100 cursor-pointer transition-opacity"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            }

            if (row.kind === 'task') {
              const status = normalizeCalStatus(row.task);
              const statusMeta = CAL_STATUS_MAP[status] ?? CAL_STATUS_MAP.TODO;
              const isDone = status === 'DONE';
              const dueMeta = formatSmartDueDateAr(row.task.dueDate, todayStr);
              const isRenaming = renamingTaskId === row.task.id;
              const durationLabel = formatEstimateCompact(row.task.estimatedMinutes);

              return (
                <div
                  key={row.rowId}
                  style={{ top: row.top, height: row.height }}
                  onContextMenu={(e) => onTaskContextMenu(e, row.task)}
                  className="absolute inset-x-0 flex items-center gap-1.5 px-2.5 border-b border-[var(--cu-gantt-row-line)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] transition-colors"
                >
                  <div className="flex-1 min-w-0 flex items-center gap-1.5 ps-2">
                    {row.hasSubtasks ? (
                      <button
                        type="button"
                        onClick={() => onToggleExpandTask(row.task.id)}
                        className="w-4 h-4 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-pointer shrink-0"
                        title={row.isExpanded ? 'إخفاء المهام الفرعية' : 'عرض المهام الفرعية'}
                      >
                        {row.isExpanded ? (
                          <ChevronDown className="w-3 h-3" />
                        ) : (
                          <ChevronLeft className="w-3 h-3" />
                        )}
                      </button>
                    ) : (
                      <span className="w-4 shrink-0" />
                    )}

                    <span
                      className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                      style={{ backgroundColor: statusMeta.color }}
                      title={statusMeta.labelAr}
                    />

                    {isRenaming ? (
                      <input
                        type="text"
                        autoFocus
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onBlur={() => {
                          if (renameDraft.trim()) onCommitRename(row.task, renameDraft.trim());
                          else onCancelRename();
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (renameDraft.trim()) onCommitRename(row.task, renameDraft.trim());
                            else onCancelRename();
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            onCancelRename();
                          }
                        }}
                        className="flex-1 min-w-0 h-6 px-1.5 rounded border border-[var(--cu-accent)] bg-[var(--cu-bg-input)] text-[11px] font-bold text-[var(--cu-text-primary)] focus:outline-none"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenTask(row.task)}
                        className={`flex-1 min-w-0 text-start text-[11px] font-bold truncate cursor-pointer hover:text-[var(--cu-accent)] transition-colors ${
                          isDone
                            ? 'line-through text-[var(--cu-text-muted)]'
                            : 'text-[var(--cu-text-primary)]'
                        }`}
                        title={row.task.title}
                      >
                        {row.task.title}
                      </button>
                    )}

                    {!row.isScheduled && (
                      <span
                        title="غير مجدولة — اسحب على المخطط للجدولة"
                        className="w-2 h-2 rounded-full bg-[var(--cu-gantt-unscheduled-dot)] shrink-0"
                      />
                    )}
                  </div>

                  {showStatus && (
                    <div className="w-[74px] shrink-0">
                      {readOnly ? (
                        <span
                          className="block text-center text-[9.5px] font-bold px-1.5 py-0.5 rounded truncate"
                          style={{
                            backgroundColor: statusMeta.softBg,
                            color: statusMeta.color,
                          }}
                        >
                          {statusMeta.labelAr}
                        </span>
                      ) : (
                        <CalendarStatusDropdown
                          value={status}
                          onChange={(nextStatus: TaskStatus) =>
                            onPatchTask(row.task, {
                              status: nextStatus,
                              isCompleted: nextStatus === 'DONE',
                              completedAt:
                                nextStatus === 'DONE' ? new Date().toISOString() : undefined,
                            })
                          }
                          className="!h-6 !px-1.5 !text-[9.5px] w-full"
                        />
                      )}
                    </div>
                  )}

                  {showPriority && (
                    <div className="w-[68px] shrink-0">
                      {readOnly ? (
                        <span className="block text-center text-[9.5px] font-bold text-[var(--cu-text-muted)]">
                          {row.task.priority}
                        </span>
                      ) : (
                        <CalendarPriorityDropdown
                          value={row.task.priority}
                          onChange={(nextPriority: TaskPriority) =>
                            onPatchTask(row.task, { priority: nextPriority })
                          }
                          className="!h-6 !px-1.5 !text-[9.5px] w-full"
                        />
                      )}
                    </div>
                  )}

                  {showDuration && (
                    <span className="w-[46px] text-center text-[10px] font-mono font-bold text-[var(--cu-text-muted)] shrink-0 truncate">
                      {durationLabel || '—'}
                    </span>
                  )}

                  {showDue && (
                    <div className="w-[78px] shrink-0 flex justify-center">
                      {readOnly ? (
                        <span
                          className={`text-[10px] font-bold truncate ${
                            dueMeta.isOverdue && !isDone
                              ? 'text-rose-500'
                              : dueMeta.isToday
                              ? 'text-[var(--cu-accent)]'
                              : 'text-[var(--cu-text-muted)]'
                          }`}
                        >
                          {dueMeta.label || '—'}
                        </span>
                      ) : (
                        <CalendarDatePickerControl
                          value={row.task.dueDate || ''}
                          onChange={(nextDue) => {
                            const nextStart =
                              row.task.startDate && row.task.startDate <= nextDue
                                ? row.task.startDate
                                : nextDue;
                            onPatchTask(row.task, {
                              startDate: nextStart,
                              dueDate: nextDue,
                            });
                          }}
                          placeholder="—"
                          className={`!h-6 !px-1.5 !border-transparent hover:!border-[var(--cu-border)] !bg-transparent !text-[10px] w-full justify-center ${
                            dueMeta.isOverdue && !isDone
                              ? '!text-rose-500'
                              : dueMeta.isToday
                              ? '!text-[var(--cu-accent)]'
                              : ''
                          }`}
                        />
                      )}
                    </div>
                  )}
                </div>
              );
            }

            if (row.kind === 'subtask') {
              return (
                <div
                  key={row.rowId}
                  style={{ top: row.top, height: row.height }}
                  className="absolute inset-x-0 flex items-center gap-2 ps-9 pe-2.5 border-b border-[var(--cu-gantt-row-line)] bg-[var(--cu-bg-app)]/40 hover:bg-[var(--cu-bg-surface-hover)] transition-colors"
                >
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={() => onToggleSubtask(row.parentTaskId, row.subtask.id)}
                    className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 transition-colors ${
                      row.subtask.isCompleted
                        ? 'border-emerald-500 bg-emerald-500 text-white'
                        : 'border-[var(--cu-border-strong)] hover:border-[var(--cu-accent)]'
                    } ${readOnly ? 'cursor-default opacity-70' : 'cursor-pointer'}`}
                    aria-label={row.subtask.isCompleted ? 'إلغاء إكمال المهمة الفرعية' : 'إكمال المهمة الفرعية'}
                  >
                    {row.subtask.isCompleted && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                  </button>
                  <span
                    className={`text-[10.5px] font-semibold truncate ${
                      row.subtask.isCompleted
                        ? 'line-through text-[var(--cu-text-muted)]'
                        : 'text-[var(--cu-text-secondary)]'
                    }`}
                  >
                    {row.subtask.title}
                  </span>
                </div>
              );
            }

            // inline-add row
            const isActiveAdd = activeAddGroupKey === row.groupKey;
            return (
              <div
                key={row.rowId}
                style={{ top: row.top, height: row.height }}
                data-gantt-export-ignore="true"
                className="absolute inset-x-0 flex items-center px-3 border-b border-[var(--cu-gantt-row-line)] bg-[var(--cu-bg-surface)]"
              >
                {readOnly ? (
                  <span className="text-[10px] text-[var(--cu-text-muted)]" />
                ) : isActiveAdd ? (
                  <input
                    type="text"
                    autoFocus
                    value={inlineDraft}
                    onChange={(e) => setInlineDraft(e.target.value)}
                    onBlur={() => void handleInlineSubmit(row.group)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleInlineSubmit(row.group);
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        setInlineDraft('');
                        setActiveAddGroupKey(null);
                      }
                    }}
                    placeholder="اكتب اسم المهمة واضغط Enter..."
                    className="w-full h-6 px-2 rounded border border-[var(--cu-accent)] bg-[var(--cu-bg-input)] text-[11px] font-semibold text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveAddGroupKey(row.groupKey);
                      setInlineDraft('');
                    }}
                    className="w-full h-6 px-2 rounded flex items-center gap-1.5 text-[10.5px] font-bold text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                    <span>إضافة مهمة</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* RTL Resizable Splitter Handle (placed on physical LEFT / end edge) */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="تغيير عرض قائمة المهام"
        data-gantt-export-ignore="true"
        onPointerDown={handleResizePointerDown}
        className={`absolute top-0 bottom-0 -end-[3px] w-[6px] z-30 cursor-col-resize transition-colors ${
          isResizing
            ? 'bg-[var(--cu-accent)]'
            : 'hover:bg-[var(--cu-accent)]/50'
        }`}
      />
    </div>
  );
};
