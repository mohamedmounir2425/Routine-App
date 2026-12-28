import React, { useMemo, useRef, useState } from 'react';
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
  Calendar,
  Clock,
  Flag,
  GitBranch,
  Hourglass,
  ListTree,
  Pause,
  Play,
  Plus,
} from 'lucide-react';
import type { LifeProject, LifeTask, Workstream } from '../../../types';
import {
  CLICKUP_PRIORITY_MAP,
  formatCurrencyCompact,
  formatElapsedTimer,
  formatMinutesCompact,
  formatShortDueDate,
  getTaskDueState,
} from '../design/clickupTokens';
import { normalizeTaskStatus } from '../focus/focusEngine';
import {
  buildProjectMap,
  buildWorkstreamMap,
  getSubtaskStats,
  getTaskTrackedMinutes,
  resolveTaskWorkstreamId,
  type WorkBoardGroupBy,
  type WorkTaskGroup,
} from './workWorkspaceEngine';

interface WorkKanbanViewProps {
  groups: WorkTaskGroup[];
  groupBy: WorkBoardGroupBy;
  projects: LifeProject[];
  workstreams: Workstream[];
  focusedTaskId: string | null;
  elapsedSeconds: number;
  onSelectTask: (taskId: string) => void;
  onMoveTask: (taskId: string, targetColumnKey: string, targetIndex: number) => Promise<void>;
  onQuickAdd: (title: string, columnKey: string) => Promise<void>;
  onToggleFocus: (taskId: string) => Promise<void>;
}

interface CardContentProps {
  task: LifeTask;
  project?: LifeProject;
  workstream?: Workstream;
  isFocused: boolean;
  elapsedSeconds: number;
  onSelectTask: (taskId: string) => void;
  onToggleFocus: (taskId: string) => Promise<void>;
  isOverlay?: boolean;
}

const KanbanCardBody: React.FC<CardContentProps> = ({
  task,
  project,
  workstream,
  isFocused,
  elapsedSeconds,
  onSelectTask,
  onToggleFocus,
  isOverlay = false,
}) => {
  const status = normalizeTaskStatus(task);
  const isDone = status === 'DONE';
  const priorityMeta = CLICKUP_PRIORITY_MAP[task.priority || 'medium'];
  const dueState = getTaskDueState(task.dueDate, isDone);
  const subStats = getSubtaskStats(task);
  const trackedMins = getTaskTrackedMinutes(task);
  const depCount = task.dependsOnTaskIds?.length ?? 0;

  return (
    <div
      className={`rounded-lg border p-2.5 space-y-2 transition-all ${
        isOverlay
          ? 'border-[var(--cu-accent)] bg-[var(--cu-bg-elevated)] shadow-[var(--cu-shadow-popover)] rotate-[1.5deg] cursor-grabbing'
          : isFocused
          ? 'border-[var(--cu-status-done)]/60 bg-[var(--cu-bg-surface)] shadow-[var(--cu-shadow-card)]'
          : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:border-[var(--cu-border-strong)] shadow-[var(--cu-shadow-card)] hover:shadow-[var(--cu-shadow-card-hover)]'
      }`}
    >
      {/* Breadcrumb line */}
      {(workstream || project) && (
        <div className="flex items-center gap-1 text-[10px] text-[var(--cu-text-muted)] truncate">
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{ backgroundColor: project?.color || workstream?.color || '#7b68ee' }}
          />
          <span className="truncate">
            {workstream && project
              ? `${workstream.name} • ${project.title}`
              : project?.title || workstream?.name}
          </span>
        </div>
      )}

      {/* Title */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onSelectTask(task.id);
        }}
        className={`w-full text-start text-xs font-bold leading-snug cursor-pointer hover:text-[var(--cu-accent)] transition-colors ${
          isDone ? 'line-through text-[var(--cu-text-muted)]' : 'text-[var(--cu-text-primary)]'
        }`}
      >
        {task.title}
      </button>

      {/* Waiting context chip */}
      {status === 'WAITING' && task.waitingContext?.waitingOn && (
        <div className="px-1.5 py-0.5 rounded bg-[var(--cu-status-waiting-soft)] text-[var(--cu-status-waiting)] text-[10px] font-semibold flex items-center gap-1 truncate">
          <Hourglass className="w-2.5 h-2.5 shrink-0" />
          <span className="truncate">بانتظار: {task.waitingContext.waitingOn}</span>
        </div>
      )}

      {/* Subtasks + Dependencies chips */}
      {(subStats.total > 0 || depCount > 0) && (
        <div className="flex items-center gap-1.5 flex-wrap text-[10px] font-mono text-[var(--cu-text-muted)]">
          {subStats.total > 0 && (
            <span className="px-1.5 py-0.2 rounded bg-[var(--cu-bg-app)] border border-[var(--cu-border)] flex items-center gap-1">
              <ListTree className="w-2.5 h-2.5" />
              <span>
                {subStats.completed}/{subStats.total}
              </span>
            </span>
          )}
          {depCount > 0 && (
            <span className="px-1.5 py-0.2 rounded bg-[var(--cu-bg-app)] border border-[var(--cu-border)] flex items-center gap-1">
              <GitBranch className="w-2.5 h-2.5" />
              <span>{depCount}</span>
            </span>
          )}
        </div>
      )}

      {/* Footer Meta: Priority Flag, Due Date, Tracked/Est, Focus Timer */}
      <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--cu-border)]/70">
        <div className="flex items-center gap-2 min-w-0">
          <span title={`الأولوية: ${priorityMeta.labelAr}`} className="shrink-0">
            <Flag
              className="w-3 h-3"
              style={{ color: priorityMeta.color, fill: priorityMeta.color }}
            />
          </span>

          {task.dueDate && (
            <span
              className={`flex items-center gap-0.5 text-[10px] font-semibold shrink-0 ${
                dueState === 'overdue'
                  ? 'text-red-400'
                  : dueState === 'today'
                  ? 'text-amber-400'
                  : 'text-[var(--cu-text-muted)]'
              }`}
            >
              <Calendar className="w-2.5 h-2.5" />
              <span>{formatShortDueDate(task.dueDate)}</span>
            </span>
          )}

          {(trackedMins > 0 || task.estimatedMinutes) && (
            <span className="flex items-center gap-0.5 text-[10px] font-mono text-[var(--cu-text-muted)] truncate">
              <Clock className="w-2.5 h-2.5 shrink-0" />
              <span>
                {formatMinutesCompact(trackedMins)}
                {task.estimatedMinutes ? `/${formatMinutesCompact(task.estimatedMinutes)}` : ''}
              </span>
            </span>
          )}
        </div>

        {/* Direct Focus Timer Play/Pause */}
        {!isOverlay && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              void onToggleFocus(task.id);
            }}
            className={`h-5 px-1.5 rounded flex items-center gap-1 text-[10px] font-mono font-bold shrink-0 cursor-pointer transition-all ${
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
    </div>
  );
};

interface SortableCardProps {
  task: LifeTask;
  project?: LifeProject;
  workstream?: Workstream;
  isFocused: boolean;
  elapsedSeconds: number;
  onSelectTask: (taskId: string) => void;
  onToggleFocus: (taskId: string) => Promise<void>;
}

const SortableKanbanCard: React.FC<SortableCardProps> = ({
  task,
  project,
  workstream,
  isFocused,
  elapsedSeconds,
  onSelectTask,
  onToggleFocus,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.3 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className="cursor-grab active:cursor-grabbing touch-manipulation"
    >
      <KanbanCardBody
        task={task}
        project={project}
        workstream={workstream}
        isFocused={isFocused}
        elapsedSeconds={elapsedSeconds}
        onSelectTask={onSelectTask}
        onToggleFocus={onToggleFocus}
      />
    </div>
  );
};

interface KanbanColumnProps {
  group: WorkTaskGroup;
  groupBy: WorkBoardGroupBy;
  projectMap: Map<string, LifeProject>;
  workstreamMap: Map<string, Workstream>;
  focusedTaskId: string | null;
  elapsedSeconds: number;
  onSelectTask: (taskId: string) => void;
  onQuickAdd: (title: string, columnKey: string) => Promise<void>;
  onToggleFocus: (taskId: string) => Promise<void>;
}

const KanbanColumn: React.FC<KanbanColumnProps> = ({
  group,
  groupBy,
  projectMap,
  workstreamMap,
  focusedTaskId,
  elapsedSeconds,
  onSelectTask,
  onQuickAdd,
  onToggleFocus,
}) => {
  const { setNodeRef, isOver } = useDroppable({
    id: `col:${group.key}`,
  });

  const [isAdding, setIsAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  const submitAdd = async () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    setDraft('');
    await onQuickAdd(trimmed, group.key);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const openQuickAdd = () => {
    setIsAdding(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  return (
    <div
      ref={setNodeRef}
      className={`w-[288px] sm:w-[296px] shrink-0 flex flex-col max-h-full rounded-xl border bg-[var(--cu-bg-column)] transition-colors ${
        isOver
          ? 'border-[var(--cu-accent)] ring-1 ring-[var(--cu-accent)]/40'
          : 'border-[var(--cu-border)]'
      }`}
    >
      {/* Top ClickUp Colored Accent Line */}
      <div
        className="h-[3px] w-full rounded-t-xl shrink-0"
        style={{ backgroundColor: group.color }}
      />

      {/* Column Header */}
      <div className="px-2.5 h-9 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          {groupBy === 'status' ? (
            <span
              className="h-5 px-2 rounded-[4px] text-[10px] font-extrabold text-white flex items-center shrink-0"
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
              <span className="truncate">{group.label}</span>
            </span>
          )}
          <span className="text-[11px] font-mono font-semibold text-[var(--cu-text-muted)]">
            {group.tasks.length}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {group.totalTrackedMinutes > 0 && (
            <span
              className="text-[10px] font-mono text-[var(--cu-text-muted)]"
              title={
                group.totalBillableAmount > 0
                  ? formatCurrencyCompact(group.totalBillableAmount, group.currency)
                  : undefined
              }
            >
              {formatMinutesCompact(group.totalTrackedMinutes)}
            </span>
          )}
          <button
            type="button"
            onClick={openQuickAdd}
            className="w-6 h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
            title="إضافة مهمة في هذا العمود"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Cards Scroll Area */}
      <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-2 min-h-[120px]">
        <SortableContext
          items={group.tasks.map((t) => t.id)}
          strategy={verticalListSortingStrategy}
        >
          {group.tasks.map((task) => {
            const project = task.projectId ? projectMap.get(task.projectId) : undefined;
            const wsId = resolveTaskWorkstreamId(task, projectMap);
            const workstream = wsId ? workstreamMap.get(wsId) : undefined;
            return (
              <SortableKanbanCard
                key={task.id}
                task={task}
                project={project}
                workstream={workstream}
                isFocused={focusedTaskId === task.id}
                elapsedSeconds={elapsedSeconds}
                onSelectTask={onSelectTask}
                onToggleFocus={onToggleFocus}
              />
            );
          })}
        </SortableContext>

        {group.tasks.length === 0 && !isAdding && (
          <div className="h-16 rounded-lg border border-dashed border-[var(--cu-border)] flex items-center justify-center text-[11px] text-[var(--cu-text-muted)]">
            اسحب مهمة هنا
          </div>
        )}

        {/* Inline Quick Add */}
        {isAdding ? (
          <div className="rounded-lg border border-[var(--cu-accent)] bg-[var(--cu-bg-surface)] p-2 space-y-1.5">
            <input
              ref={inputRef}
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void submitAdd();
                } else if (e.key === 'Escape') {
                  setDraft('');
                  setIsAdding(false);
                }
              }}
              placeholder="عنوان المهمة... (Enter)"
              className="w-full h-7 px-2 rounded bg-transparent text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none"
            />
            <div className="flex items-center justify-end gap-1">
              <button
                type="button"
                onClick={() => {
                  setDraft('');
                  setIsAdding(false);
                }}
                className="h-6 px-2 rounded text-[10px] font-semibold text-[var(--cu-text-muted)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => void submitAdd()}
                className="h-6 px-2.5 rounded bg-[var(--cu-accent)] text-white text-[10px] font-bold cursor-pointer"
              >
                إضافة
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={openQuickAdd}
            className="w-full h-8 px-2 rounded-lg flex items-center gap-1 text-[11px] font-semibold text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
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
  groups,
  groupBy,
  projects,
  workstreams,
  focusedTaskId,
  elapsedSeconds,
  onSelectTask,
  onMoveTask,
  onQuickAdd,
  onToggleFocus,
}) => {
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);

  const projectMap = useMemo(() => buildProjectMap(projects), [projects]);
  const workstreamMap = useMemo(() => buildWorkstreamMap(workstreams), [workstreams]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const activeTask = useMemo(() => {
    if (!activeTaskId) return null;
    for (const group of groups) {
      const found = group.tasks.find((t) => t.id === activeTaskId);
      if (found) return found;
    }
    return null;
  }, [activeTaskId, groups]);

  const findColumnOfTask = (taskId: string): WorkTaskGroup | undefined =>
    groups.find((g) => g.tasks.some((t) => t.id === taskId));

  const handleDragStart = (event: DragStartEvent) => {
    setActiveTaskId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveTaskId(null);
    if (!over) return;

    const draggedId = String(active.id);
    const overId = String(over.id);

    // Resolve target column & index
    if (overId.startsWith('col:')) {
      const targetColKey = overId.slice(4);
      const targetCol = groups.find((g) => g.key === targetColKey);
      if (!targetCol) return;
      void onMoveTask(draggedId, targetColKey, targetCol.tasks.length);
      return;
    }

    const targetCol = findColumnOfTask(overId);
    if (!targetCol) return;
    const overIndex = targetCol.tasks.findIndex((t) => t.id === overId);
    void onMoveTask(draggedId, targetCol.key, overIndex >= 0 ? overIndex : targetCol.tasks.length);
  };

  return (
    <div className="flex-1 overflow-x-auto overflow-y-hidden bg-[var(--cu-bg-app)] p-2.5 sm:p-3">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setActiveTaskId(null)}
      >
        <div className="flex items-start gap-2.5 h-full min-w-max pb-2">
          {groups.map((group) => (
            <KanbanColumn
              key={group.key}
              group={group}
              groupBy={groupBy}
              projectMap={projectMap}
              workstreamMap={workstreamMap}
              focusedTaskId={focusedTaskId}
              elapsedSeconds={elapsedSeconds}
              onSelectTask={onSelectTask}
              onQuickAdd={onQuickAdd}
              onToggleFocus={onToggleFocus}
            />
          ))}
        </div>

        <DragOverlay>
          {activeTask ? (
            <div className="w-[280px]">
              <KanbanCardBody
                task={activeTask}
                project={activeTask.projectId ? projectMap.get(activeTask.projectId) : undefined}
                workstream={
                  resolveTaskWorkstreamId(activeTask, projectMap)
                    ? workstreamMap.get(resolveTaskWorkstreamId(activeTask, projectMap)!)
                    : undefined
                }
                isFocused={focusedTaskId === activeTask.id}
                elapsedSeconds={elapsedSeconds}
                onSelectTask={() => {}}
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
