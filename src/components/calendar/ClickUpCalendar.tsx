import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCenter,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
  type Modifier,
} from '@dnd-kit/core';
import { getEventCoordinates } from '@dnd-kit/utilities';
import * as Dialog from '@radix-ui/react-dialog';
import { liveQuery } from 'dexie';
import { ExternalLink, Eye, Filter, Inbox, Plus, Search, SlidersHorizontal, Trash2, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../../db/database';
import { deleteTask, saveTask } from '../../db/taskQueries';
import { isShoppingTask } from '../../features/home/public';
import { useIsMobile } from '../../hooks/useIsMobile';
import {
  getCalendarViewConfig,
  saveCalendarViewConfig,
} from '../../db/calendarConfigQueries';
import {
  getPersistedActiveFocusState,
  pauseActiveFocus,
  startTaskFocus,
  type ActiveFocusState,
} from '../../features/work/public';
import {
  loadCalendarContextData,
  type CalendarContextData,
} from './calendarContextLayers';
import type { CalendarContextLayers } from '../../shared/calendar/calendarTypes';

// Exact RTL/LTR-agnostic cursor-centering modifier for DragOverlay.
// No matter where a user grabs a 248px Backlog card or wide multi-day bar,
// the overlay pill stays dead-centered directly under the pointer!
const snapOverlayToCursor: Modifier = ({
  activatorEvent,
  draggingNodeRect,
  overlayNodeRect,
  transform,
}) => {
  if (activatorEvent && draggingNodeRect && overlayNodeRect) {
    const coords = getEventCoordinates(activatorEvent);
    if (coords) {
      return {
        ...transform,
        x: transform.x + (coords.x - draggingNodeRect.left - overlayNodeRect.width / 2),
        y: transform.y + (coords.y - draggingNodeRect.top - overlayNodeRect.height / 2),
      };
    }
  }
  return transform;
};

// Always prefer the cell/slot directly beneath the pointer cursor in RTL & LTR.
const calendarCollisionDetection: CollisionDetection = (args) => {
  const pointerCollisions = pointerWithin(args);
  if (pointerCollisions.length > 0) return pointerCollisions;
  return closestCenter(args);
};
import {
  areCalendarConfigsEqual,
  buildAllDayDatePatch,
  buildTimedSlotPatch,
  createDefaultCalendarViewConfig,
  diffDaysStr,
  getRangeDates,
  getTaskDateRange,
  isTaskAllDay,
  navigateAnchorDate,
  shiftTaskByDays,
  toLocalDateStr,
} from '../../shared/calendar/calendarMath';
import type {
  CalendarFilterState,
  CalendarSavedFilter,
  CalendarViewConfig,
  CalendarViewMode,
} from '../../shared/calendar/calendarTypes';
import type { GoalPlan, LifeProject, PlanMilestone, Workstream } from '../../types/lifeOs';
import type { LifeSpaceId } from '../../types/spaces';
import type {
  CalendarItemType,
  LifeTask,
  TaskPriority,
  TaskStatus,
} from '../../types/tasks';
import {
  SPACE_META,
  SPACE_ORDER,
  applyCalendarFilters,
  countActiveCalendarFilters,
  createCalendarTask,
  duplicateCalendarTask,
  extractAllTags,
  formatPeriodTitle,
  getTaskAccentColor,
  isHomeRoutineTask,
  loadCalendarData,
  normalizeCalStatus,
  type CreateCalendarTaskInput,
  type HomeCalendarCategoryFilter,
} from './calendarAdapter';
import {
  CalendarDatePickerControl,
  CalendarPriorityDropdown,
  CalendarSelectDropdown,
  CalendarStatusDropdown,
} from './CalendarFormControls';
import { CalendarToolbar } from './CalendarToolbar';
import { CalendarMonthGrid } from './CalendarMonthGrid';
import { CalendarMobileMonthView } from './CalendarMobileMonthView';
import { CalendarScheduleView } from './CalendarScheduleView';
import { CalendarTimeGrid } from './CalendarTimeGrid';
import { CalendarBacklogSidebar } from './CalendarBacklogSidebar';
import { CalendarFilterPopover } from './CalendarFilterPopover';
import type { QuickCreateAnchor } from './CalendarQuickCreatePopover';
import type { ContextMenuState } from './CalendarTaskContextMenu';
const CalendarQuickCreatePopover = lazy(() =>
  import('./CalendarQuickCreatePopover').then((m) => ({ default: m.CalendarQuickCreatePopover }))
);
const CalendarTaskContextMenu = lazy(() =>
  import('./CalendarTaskContextMenu').then((m) => ({ default: m.CalendarTaskContextMenu }))
);
const CalendarFullCreateModal = lazy(() =>
  import('./CalendarFullCreateModal').then((m) => ({ default: m.CalendarFullCreateModal }))
);
const CalendarCustomizeDrawer = lazy(() =>
  import('./CalendarCustomizeDrawer').then((m) => ({ default: m.CalendarCustomizeDrawer }))
);
import { CalendarFilterBody } from './CalendarFilterPopover';
import { ResponsiveOverlay } from '../ui/ResponsiveOverlay';

export interface ClickUpCalendarProps {
  mode: 'space' | 'global';
  spaceId?: LifeSpaceId;
  projectId?: string;
  workstreamId?: string;
  unassignedOnly?: boolean;
  excludeRecurring?: boolean;
  homeCategoryFilter?: HomeCalendarCategoryFilter;
  defaultHomeKind?: 'general' | 'maintenance' | 'routine';
  refreshKey?: number;
  scopeKeyOverride?: string;
  readOnly?: boolean;
  externalData?: { tasks: LifeTask[]; projects?: LifeProject[] };
  onExternalSaveTask?: (task: LifeTask) => Promise<void>;
  onExternalDeleteTask?: (taskId: string) => Promise<void>;
  extraReadOnlyTasks?: Array<{ task: LifeTask; badgeLabel: string }>;
  toolbarExtra?: React.ReactNode;
  onOpenTask?: (task: LifeTask) => boolean | void;
  onTaskCreated?: (task: LifeTask) => void;
  onTasksChanged?: () => void;
  dir?: 'ltr' | 'rtl';
  className?: string;
  hideMobileActionBar?: boolean;
}

const ReadOnlySharedTaskDialog: React.FC<{
  task: LifeTask | null;
  badgeLabel?: string;
  dir?: 'ltr' | 'rtl';
  onClose: () => void;
}> = ({ task, badgeLabel, dir = 'rtl', onClose }) => {
  if (!task) return null;
  const range = getTaskDateRange(task);
  const status = normalizeCalStatus(task);
  const statusLabel =
    status === 'DONE'
      ? 'مكتملة'
      : status === 'IN_PROGRESS'
      ? 'قيد التنفيذ'
      : status === 'WAITING'
      ? 'في الانتظار'
      : status === 'IN_REVIEW'
      ? 'قيد المراجعة'
      : 'مطلوبة';
  const priorityLabel =
    task.priority === 'high' ? 'عاجلة' : task.priority === 'low' ? 'مرنة' : 'متوسطة';

  return (
    <Dialog.Root open={Boolean(task)} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[200] bg-black/50 backdrop-blur-[2px]" />
        <Dialog.Content
          dir={dir}
          className="fixed left-1/2 top-1/2 z-[205] w-[min(440px,calc(100vw-24px))] max-h-[85vh] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] font-tajawal focus:outline-none"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--cu-border)]">
            <div className="flex items-center gap-2 min-w-0">
              <Eye className="w-4 h-4 text-amber-500 shrink-0" />
              <Dialog.Title className="text-sm font-extrabold truncate">
                تفاصيل مهمة (مشاهدة فقط)
              </Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="إغلاق"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </Dialog.Close>
          </div>

          <div className="p-4 space-y-3">
            {badgeLabel && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                <Users className="w-3 h-3" />
                {badgeLabel}
              </span>
            )}

            <h3 className="text-base font-extrabold text-[var(--cu-text-primary)] leading-snug break-words">
              {task.title}
            </h3>

            {task.description && (
              <p className="rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] p-3 text-xs leading-relaxed text-[var(--cu-text-secondary)] whitespace-pre-wrap">
                {task.description}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] px-3 py-2">
                <span className="block text-[10px] font-bold text-[var(--cu-text-muted)]">الحالة</span>
                <span className="font-bold">{statusLabel}</span>
              </div>
              <div className="rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] px-3 py-2">
                <span className="block text-[10px] font-bold text-[var(--cu-text-muted)]">الأولوية</span>
                <span className="font-bold">{priorityLabel}</span>
              </div>
              {range?.startDate && (
                <div className="rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] px-3 py-2">
                  <span className="block text-[10px] font-bold text-[var(--cu-text-muted)]">تاريخ البداية</span>
                  <span className="font-mono font-bold">{range.startDate}</span>
                </div>
              )}
              {range?.endDate && (
                <div className="rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] px-3 py-2">
                  <span className="block text-[10px] font-bold text-[var(--cu-text-muted)]">تاريخ النهاية</span>
                  <span className="font-mono font-bold">{range.endDate}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end px-4 py-3 border-t border-[var(--cu-border)] bg-[var(--cu-bg-surface)] rounded-b-2xl">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-4 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-elevated)] hover:bg-[var(--cu-bg-surface-hover)] text-xs font-bold text-[var(--cu-text-primary)] cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};

interface QuickEditDialogProps {
  task: LifeTask | null;
  mode: 'space' | 'global';
  plans: GoalPlan[];
  milestones: PlanMilestone[];
  onClose: () => void;
  onSave: (taskId: string, patch: Partial<LifeTask>) => void;
  onDelete: (task: LifeTask) => void;
}

const BuiltinTaskEditDialog: React.FC<QuickEditDialogProps> = ({
  task,
  mode,
  plans,
  milestones,
  onClose,
  onSave,
  onDelete,
}) => {
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>('TODO');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [spaceId, setSpaceId] = useState<LifeSpaceId>('work');
  const [planId, setPlanId] = useState('');
  const [milestoneId, setMilestoneId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');

  useEffect(() => {
    if (!task) return;
    setTitle(task.title);
    setDescription(task.description ?? '');
    setStatus(normalizeCalStatus(task));
    setPriority(task.priority);
    setSpaceId(task.spaceId);
    setPlanId(task.planId ?? '');
    setMilestoneId(task.milestoneId ?? '');
    const range = getTaskDateRange(task);
    setStartDate(range?.startDate ?? '');
    setDueDate(range?.endDate ?? '');
  }, [task]);

  const activePlans = useMemo(
    () => plans.filter((p) => p.status !== 'completed' || p.id === planId),
    [plans, planId]
  );

  const selectedPlanMilestones = useMemo(
    () =>
      planId
        ? milestones.filter((m) => m.planId === planId).sort((a, b) => a.order - b.order)
        : [],
    [milestones, planId]
  );

  if (!task) return null;

  const targetSpaceRoute = planId
    ? `/plans/roadmap/${planId}`
    : spaceId === 'plans'
    ? '/plans/tasks'
    : spaceId === 'health'
    ? '/health/tasks'
    : spaceId === 'worship'
    ? '/worship'
    : spaceId === 'home'
    ? '/home/tasks'
    : '/work/tasks';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    const patch: Partial<LifeTask> = {
      title: trimmed,
      description: description.trim() || undefined,
      status,
      isCompleted: status === 'DONE',
      completedAt: status === 'DONE' ? task.completedAt || new Date().toISOString() : undefined,
      priority,
      spaceId,
      planId: spaceId === 'plans' ? planId || undefined : task.planId,
      milestoneId:
        spaceId === 'plans'
          ? planId && milestoneId
            ? milestoneId
            : undefined
          : task.milestoneId,
    };
    const originalRange = getTaskDateRange(task);
    if (startDate || dueDate) {
      const s = startDate || dueDate;
      const d = dueDate && dueDate >= s ? dueDate : s;
      const datesChanged =
        !originalRange || originalRange.startDate !== s || originalRange.endDate !== d;
      if (datesChanged) {
        patch.startDate = s;
        patch.dueDate = d;
        // Clear stale timed timestamps if the user edited dates on a timed item
        if (!isTaskAllDay(task)) {
          patch.isAllDay = true;
          patch.startAt = undefined;
          patch.endAt = undefined;
          patch.scheduledTime = undefined;
        }
      }
    }
    onSave(task.id, patch);
    onClose();
  };

  return (
    <Dialog.Root open={Boolean(task)} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[200] bg-black/50 backdrop-blur-[2px]" />
        <Dialog.Content
          dir="rtl"
          className="fixed left-1/2 top-1/2 z-[205] w-[min(480px,calc(100vw-24px))] max-h-[88vh] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] font-tajawal focus:outline-none"
        >
          <form onSubmit={handleSubmit}>
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--cu-border)]">
              <Dialog.Title className="text-sm font-extrabold">تفاصيل المهمة</Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="إغلاق"
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </Dialog.Close>
            </div>

            <div className="p-4 space-y-3">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-sm font-bold text-[var(--cu-text-primary)] focus:outline-none focus:border-[var(--cu-accent)]"
              />

              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder="الوصف والملاحظات..."
                className="w-full p-2.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] focus:outline-none focus:border-[var(--cu-accent)] resize-none"
              />

              {mode === 'global' && (
                <div className="flex flex-wrap gap-1.5">
                  {SPACE_ORDER.map((spId) => {
                    const meta = SPACE_META[spId];
                    const active = spaceId === spId;
                    return (
                      <button
                        key={spId}
                        type="button"
                        onClick={() => {
                          setSpaceId(spId);
                          if (spId !== 'plans') {
                            setPlanId('');
                            setMilestoneId('');
                          }
                        }}
                        className={`h-7 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                          active ? '' : 'border-[var(--cu-border)] text-[var(--cu-text-secondary)]'
                        }`}
                        style={
                          active
                            ? { backgroundColor: meta.softBg, borderColor: meta.color }
                            : undefined
                        }
                      >
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: meta.color }} />
                        {meta.labelAr}
                      </button>
                    );
                  })}
                </div>
              )}

              {spaceId === 'plans' && activePlans.length > 0 && (
                <div className={`grid gap-2.5 ${planId && selectedPlanMilestones.length > 0 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  <div className="space-y-1">
                    <span className="block text-[10px] font-bold text-[var(--cu-text-muted)]">الخطة</span>
                    <CalendarSelectDropdown<string>
                      value={planId}
                      onChange={(nextPlanId) => {
                        setPlanId(nextPlanId);
                        setMilestoneId('');
                      }}
                      options={[
                        { value: '', label: 'بدون خطة' },
                        ...activePlans.map((p) => ({
                          value: p.id,
                          label: p.title,
                          dotColor: p.color,
                          emoji: p.icon,
                        })),
                      ]}
                      className="w-full"
                    />
                  </div>
                  {planId && selectedPlanMilestones.length > 0 && (
                    <div className="space-y-1">
                      <span className="block text-[10px] font-bold text-[var(--cu-text-muted)]">المعلم</span>
                      <CalendarSelectDropdown<string>
                        value={milestoneId}
                        onChange={setMilestoneId}
                        options={[
                          { value: '', label: 'بدون معلم' },
                          ...selectedPlanMilestones.map((m) => ({
                            value: m.id,
                            label: m.title,
                          })),
                        ]}
                        className="w-full"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <CalendarStatusDropdown
                  value={status}
                  onChange={setStatus}
                  className="w-full"
                />
                <CalendarPriorityDropdown
                  value={priority}
                  onChange={setPriority}
                  className="w-full"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <span className="block text-[10px] font-bold text-[var(--cu-text-muted)]">تاريخ البداية</span>
                  <CalendarDatePickerControl
                    value={startDate}
                    onChange={(val) => {
                      setStartDate(val);
                      if (dueDate && dueDate < val) setDueDate(val);
                    }}
                    allowClear
                    onClear={() => setStartDate('')}
                    className="w-full"
                  />
                </div>
                <div className="space-y-1">
                  <span className="block text-[10px] font-bold text-[var(--cu-text-muted)]">تاريخ النهاية</span>
                  <CalendarDatePickerControl
                    value={dueDate}
                    minDate={startDate || undefined}
                    onChange={setDueDate}
                    allowClear
                    onClear={() => setDueDate('')}
                    className="w-full"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-[var(--cu-border)] bg-[var(--cu-bg-surface)] rounded-b-2xl">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onDelete(task);
                    onClose();
                  }}
                  className="h-8 px-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-500 text-xs font-bold flex items-center gap-1 cursor-pointer hover:bg-rose-500/20"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  حذف
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate(targetSpaceRoute);
                  }}
                  className="h-8 px-2.5 rounded-lg border border-[var(--cu-border)] text-[11px] font-bold text-[var(--cu-text-secondary)] hover:text-[var(--cu-accent)] hover:border-[var(--cu-accent-border)] flex items-center gap-1 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>فتح في المساحة</span>
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-8 px-3 rounded-lg border border-[var(--cu-border)] text-xs font-bold text-[var(--cu-text-secondary)] cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="h-8 px-4 rounded-lg bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-[var(--space-primary-fg,#ffffff)] text-xs font-bold cursor-pointer"
                >
                  حفظ التغييرات
                </button>
              </div>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};

export const ClickUpCalendar: React.FC<ClickUpCalendarProps> = ({
  mode,
  spaceId,
  projectId,
  workstreamId,
  unassignedOnly = false,
  excludeRecurring = false,
  homeCategoryFilter = 'all',
  defaultHomeKind = 'general',
  refreshKey,
  scopeKeyOverride,
  readOnly = false,
  externalData,
  onExternalSaveTask,
  onExternalDeleteTask,
  extraReadOnlyTasks,
  toolbarExtra,
  onOpenTask,
  onTaskCreated,
  onTasksChanged,
  dir = 'rtl',
  className = '',
  hideMobileActionBar = false,
}) => {
  const computedScopeKey = useMemo(() => {
    if (mode === 'global') return 'global';
    if (projectId) return `${spaceId ?? 'work'}:proj:${projectId}`;
    if (workstreamId) return `${spaceId ?? 'work'}:ws:${workstreamId}`;
    return spaceId ?? 'work';
  }, [mode, spaceId, projectId, workstreamId]);
  const scopeKey = scopeKeyOverride ?? computedScopeKey;
  const hasExternalData = externalData !== undefined;

  const isMobile = useIsMobile(768);
  const excludeLegacyShopping = mode === 'space' && spaceId === 'home';
  const defaultSpaceId: LifeSpaceId = spaceId ?? 'work';
  const todayStr = useMemo(() => toLocalDateStr(new Date()), []);
  const [anchorDateStr, setAnchorDateStr] = useState(todayStr);
  const [selectedMobileDate, setSelectedMobileDate] = useState(todayStr);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [navigationNonce, setNavigationNonce] = useState(0);

  const [tasks, setTasks] = useState<LifeTask[]>([]);
  const [projects, setProjects] = useState<LifeProject[]>([]);
  const [workstreams, setWorkstreams] = useState<Workstream[]>([]);
  const [plans, setPlans] = useState<GoalPlan[]>([]);
  const [milestones, setMilestones] = useState<PlanMilestone[]>([]);
  const [loading, setLoading] = useState(true);

  const [savedConfig, setSavedConfig] = useState<CalendarViewConfig>(() =>
    createDefaultCalendarViewConfig(scopeKey, mode)
  );
  const [draftConfig, setDraftConfig] = useState<CalendarViewConfig>(() =>
    createDefaultCalendarViewConfig(scopeKey, mode)
  );

  const [backlogOpen, setBacklogOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [fullCreateState, setFullCreateState] = useState<{
    open: boolean;
    itemType: CalendarItemType;
    initialDate?: string;
  }>({ open: false, itemType: 'task' });

  // Single Shared Quick Create Popover & Single Shared Context Menu
  const [quickCreateAnchor, setQuickCreateAnchor] = useState<QuickCreateAnchor | null>(null);
  const [contextMenuState, setContextMenuState] = useState<ContextMenuState | null>(null);

  // Fallback internal task edit dialog when onOpenTask prop is omitted
  const [editingTask, setEditingTask] = useState<LifeTask | null>(null);
  const [viewingSharedTask, setViewingSharedTask] = useState<{
    task: LifeTask;
    badgeLabel?: string;
  } | null>(null);

  // Active dragged task for DragOverlay
  const [activeDragTask, setActiveDragTask] = useState<LifeTask | null>(null);
  const preResizeSnapshotRef = useRef<Map<string, LifeTask>>(new Map());
  const lastRefreshKeyRef = useRef<number | undefined>(refreshKey);

  // Focus Timer integration (for Focus Block Play/Pause directly from Calendar)
  const [activeFocus, setActiveFocus] = useState<ActiveFocusState>(() =>
    getPersistedActiveFocusState()
  );
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Read-only Context Layers (Prayers, Workouts, Plan Milestones)
  const [contextData, setContextData] = useState<CalendarContextData | null>(null);

  useEffect(() => {
    const onFocusChange = (e: Event) => {
      const detail = (e as CustomEvent<ActiveFocusState>).detail;
      setActiveFocus(detail ?? getPersistedActiveFocusState());
    };
    window.addEventListener('work_focus_state_changed', onFocusChange);
    return () => window.removeEventListener('work_focus_state_changed', onFocusChange);
  }, []);

  useEffect(() => {
    if (!activeFocus.focusedTaskId || !activeFocus.activeSession?.startedAt) {
      setElapsedSeconds(0);
      return;
    }
    const tick = () => {
      const startMs = new Date(activeFocus.activeSession!.startedAt).getTime();
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [activeFocus]);

  const anyLayerEnabled = Boolean(
    draftConfig.contextLayers?.prayers ||
      draftConfig.contextLayers?.workouts ||
      draftConfig.contextLayers?.milestones
  );

  useEffect(() => {
    if (!anyLayerEnabled) return;
    let active = true;
    loadCalendarContextData()
      .then((data) => {
        if (active) setContextData(data);
      })
      .catch(() => {
        // non-fatal overlay data
      });
    return () => {
      active = false;
    };
  }, [anyLayerEnabled, refreshKey]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  // Load config & data (skip Dexie tasks/projects when externalData is supplied)
  useEffect(() => {
    let active = true;
    setLoading(true);
    const configPromise = getCalendarViewConfig(scopeKey, mode);
    if (hasExternalData) {
      configPromise
        .then((cfg) => {
          if (!active) return;
          setSavedConfig(cfg);
          setDraftConfig(cfg);
          setLoading(false);
        })
        .catch((err) => {
          console.error('Failed to load calendar view config:', err);
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }

    Promise.all([configPromise, loadCalendarData({ mode, spaceId })])
      .then(([cfg, data]) => {
        if (!active) return;
        setSavedConfig(cfg);
        setDraftConfig(cfg);
        setTasks(data.tasks);
        setProjects(data.projects);
        setWorkstreams(data.workstreams);
        setPlans(data.plans);
        setMilestones(data.milestones);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Failed to initialize calendar:', err);
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [scopeKey, mode, spaceId, hasExternalData]);

  // Sync tasks/projects directly from externalData when supplied
  useEffect(() => {
    if (!externalData) return;
    setTasks(externalData.tasks);
    if (externalData.projects) {
      setProjects(externalData.projects);
    }
  }, [externalData]);

  // Silent task/project reload when parent signals external mutations via refreshKey
  useEffect(() => {
    if (hasExternalData || refreshKey === undefined || refreshKey === lastRefreshKeyRef.current) {
      return;
    }
    lastRefreshKeyRef.current = refreshKey;
    let active = true;
    loadCalendarData({ mode, spaceId })
      .then((data) => {
        if (!active) return;
        setTasks(data.tasks);
        setProjects(data.projects);
        setWorkstreams(data.workstreams);
        setPlans(data.plans);
        setMilestones(data.milestones);
      })
      .catch((err) => {
        console.error('Failed to refresh calendar tasks:', err);
      });
    return () => {
      active = false;
    };
  }, [refreshKey, mode, spaceId, hasExternalData]);

  // Live metadata sync so Workstreams, Projects, Plans, and Milestones update instantaneously
  useEffect(() => {
    if (hasExternalData) return;
    const sub = liveQuery(async () => {
      const [projList, wsList, planList, msList] = await Promise.all([
        db.projects.orderBy('createdAt').reverse().toArray(),
        db.workstreams.toArray(),
        db.plans.toArray().catch(() => [] as GoalPlan[]),
        db.planMilestones.toArray().catch(() => [] as PlanMilestone[]),
      ]);
      const sortedWs = wsList
        .filter((ws) => !ws.isArchived)
        .sort((a, b) =>
          a.sortOrder !== b.sortOrder
            ? a.sortOrder - b.sortOrder
            : a.createdAt.localeCompare(b.createdAt)
        );
      return { projList, sortedWs, planList, msList };
    }).subscribe({
      next: ({ projList, sortedWs, planList, msList }) => {
        setProjects(projList);
        setWorkstreams(sortedWs);
        setPlans(planList);
        setMilestones(msList);
      },
      error: () => {
        // non-fatal live metadata subscription error
      },
    });
    return () => sub.unsubscribe();
  }, [hasExternalData]);

  const isDirty = useMemo(
    () => !areCalendarConfigsEqual(savedConfig, draftConfig),
    [savedConfig, draftConfig]
  );

  // Debounced autosave (600ms) when draftConfig.autosave === true
  useEffect(() => {
    if (!draftConfig.autosave || !isDirty) return;
    const timer = setTimeout(() => {
      void saveCalendarViewConfig(draftConfig)
        .then((persisted) => {
          setSavedConfig(persisted);
        })
        .catch(() => {
          toast.error('تعذر حفظ إعدادات عرض التقويم');
        });
    }, 600);
    return () => clearTimeout(timer);
  }, [draftConfig, isDirty]);

  const updateDraftConfig = useCallback((patch: Partial<CalendarViewConfig>) => {
    setDraftConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSaveView = useCallback(() => {
    void saveCalendarViewConfig(draftConfig)
      .then((persisted) => {
        setSavedConfig(persisted);
        setDraftConfig(persisted);
        toast.success('تم حفظ إعدادات العرض');
      })
      .catch(() => {
        toast.error('تعذر حفظ العرض');
      });
  }, [draftConfig]);

  const handleDiscardView = useCallback(() => {
    setDraftConfig(savedConfig);
  }, [savedConfig]);

  const handleResetDefaults = useCallback(() => {
    const defaults = createDefaultCalendarViewConfig(scopeKey, mode);
    setDraftConfig(defaults);
    void saveCalendarViewConfig(defaults)
      .then((persisted) => {
        setSavedConfig(persisted);
        toast.success('تمت إعادة ضبط التقويم للإعدادات الافتراضية');
      })
      .catch(() => toast.error('تعذر إعادة الضبط'));
  }, [scopeKey, mode]);

  const projectMap = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects]
  );

  const workstreamMap = useMemo(
    () => new Map(workstreams.map((w) => [w.id, w])),
    [workstreams]
  );

  // Merge optional extraReadOnlyTasks (deduped against tasks by id)
  const { mergedTasks, sharedBadgeByTaskId } = useMemo(() => {
    const badgeMap = new Map<string, string>();
    if (!extraReadOnlyTasks || extraReadOnlyTasks.length === 0) {
      return { mergedTasks: tasks, sharedBadgeByTaskId: badgeMap };
    }
    const ownIds = new Set(tasks.map((t) => t.id));
    const extras: LifeTask[] = [];
    for (const entry of extraReadOnlyTasks) {
      if (!entry?.task || ownIds.has(entry.task.id) || badgeMap.has(entry.task.id)) continue;
      badgeMap.set(entry.task.id, entry.badgeLabel);
      extras.push(entry.task);
    }
    return {
      mergedTasks: extras.length > 0 ? [...tasks, ...extras] : tasks,
      sharedBadgeByTaskId: badgeMap,
    };
  }, [tasks, extraReadOnlyTasks]);

  const filteredTasks = useMemo(
    () =>
      applyCalendarFilters(mergedTasks, draftConfig.filters, draftConfig.showClosed, {
        projectId,
        workstreamId,
        unassignedOnly,
        homeCategoryFilter,
        projectMap,
        excludeRecurring,
        excludeLegacyShopping,
      }),
    [
      mergedTasks,
      draftConfig.filters,
      draftConfig.showClosed,
      projectId,
      workstreamId,
      unassignedOnly,
      homeCategoryFilter,
      projectMap,
      excludeRecurring,
      excludeLegacyShopping,
    ]
  );

  const availableTags = useMemo(() => extractAllTags(mergedTasks), [mergedTasks]);

  const assigneeCounts = useMemo(() => {
    let me = 0;
    let unassigned = 0;
    for (const t of mergedTasks) {
      if (t.isArchived) continue;
      if (t.assignedUserId || t.visibility !== 'household') me += 1;
      if (!t.assignedUserId) unassigned += 1;
    }
    return { all: mergedTasks.filter((t) => !t.isArchived).length, me, unassigned };
  }, [mergedTasks]);

  const unscheduledCount = useMemo(
    () =>
      tasks.filter((t) => {
        if (excludeRecurring && isHomeRoutineTask(t)) return false;
        if (excludeLegacyShopping && t.spaceId === 'home' && isShoppingTask(t)) {
          return false;
        }
        return !t.isArchived && normalizeCalStatus(t) !== 'DONE' && !getTaskDateRange(t);
      }).length,
    [tasks, excludeRecurring, excludeLegacyShopping]
  );

  const rangeDates = useMemo(() => {
    if (draftConfig.viewMode === 'month' || draftConfig.viewMode === 'schedule') return [];
    return getRangeDates(
      anchorDateStr,
      draftConfig.viewMode,
      draftConfig.weekStartsOn,
      draftConfig.showWeekends,
      draftConfig.weekendDays
    );
  }, [
    anchorDateStr,
    draftConfig.viewMode,
    draftConfig.weekStartsOn,
    draftConfig.showWeekends,
    draftConfig.weekendDays,
  ]);

  const periodTitle = useMemo(
    () => formatPeriodTitle(anchorDateStr, draftConfig.viewMode, rangeDates),
    [anchorDateStr, draftConfig.viewMode, rangeDates]
  );

  const persistTask = useCallback(
    async (task: LifeTask) => {
      if (onExternalSaveTask) {
        await onExternalSaveTask(task);
      } else if (!hasExternalData) {
        await saveTask(task);
      }
    },
    [onExternalSaveTask, hasExternalData]
  );

  const removeTask = useCallback(
    async (taskId: string) => {
      if (onExternalDeleteTask) {
        await onExternalDeleteTask(taskId);
      } else if (!hasExternalData) {
        await deleteTask(taskId);
      }
    },
    [onExternalDeleteTask, hasExternalData]
  );

  // Optimistic Task Mutations (0ms UI + rollback on persistence failure)
  const handlePatchTask = useCallback(
    (taskId: string, patch: Partial<LifeTask>) => {
      if (readOnly || sharedBadgeByTaskId.has(taskId)) return;
      let prevTask: LifeTask | undefined;
      let nextTask: LifeTask | undefined;

      setTasks((prev) =>
        prev.map((t) => {
          if (t.id !== taskId) return t;
          prevTask = t;
          nextTask = { ...t, ...patch, updatedAt: new Date().toISOString() };
          return nextTask;
        })
      );

      if (!nextTask) return;
      void persistTask(nextTask)
        .then(() => {
          onTasksChanged?.();
        })
        .catch(() => {
          if (prevTask) {
            setTasks((prev) => prev.map((t) => (t.id === taskId ? prevTask! : t)));
          }
          toast.error('تعذر حفظ التغيير في قاعدة البيانات');
        });
    },
    [readOnly, sharedBadgeByTaskId, persistTask, onTasksChanged]
  );

  const handleCreateTask = useCallback(
    (input: CreateCalendarTaskInput) => {
      if (readOnly) return;
      const created = createCalendarTask(input);
      setTasks((prev) => [...prev, created]);
      onTaskCreated?.(created);
      const willAutoRevealRoutine =
        mode === 'space' && spaceId === 'home' && excludeRecurring && isHomeRoutineTask(created);
      void persistTask(created)
        .then(() => {
          onTasksChanged?.();
          toast.success(
            willAutoRevealRoutine
              ? 'تمت إضافة الروتين وإظهار الروتين في التقويم'
              : 'تمت الإضافة إلى التقويم'
          );
        })
        .catch(() => {
          setTasks((prev) => prev.filter((t) => t.id !== created.id));
          toast.error('تعذر إنشاء المهمة');
        });
    },
    [readOnly, persistTask, onTasksChanged, onTaskCreated, mode, spaceId, excludeRecurring]
  );

  const handleDuplicateTask = useCallback(
    (source: LifeTask) => {
      if (readOnly || sharedBadgeByTaskId.has(source.id)) return;
      const copy = duplicateCalendarTask(source);
      setTasks((prev) => [...prev, copy]);
      void persistTask(copy)
        .then(() => {
          onTasksChanged?.();
          toast.success('تم تكرار المهمة');
        })
        .catch(() => {
          setTasks((prev) => prev.filter((t) => t.id !== copy.id));
          toast.error('تعذر تكرار المهمة');
        });
    },
    [readOnly, sharedBadgeByTaskId, persistTask, onTasksChanged]
  );

  const handleDeleteTask = useCallback(
    (target: LifeTask) => {
      if (readOnly || sharedBadgeByTaskId.has(target.id)) return;
      setTasks((prev) => prev.filter((t) => t.id !== target.id));
      void removeTask(target.id)
        .then(() => {
          onTasksChanged?.();
          toast.success('تم حذف المهمة');
        })
        .catch(() => {
          setTasks((prev) => [...prev, target]);
          toast.error('تعذر حذف المهمة');
        });
    },
    [readOnly, sharedBadgeByTaskId, removeTask, onTasksChanged]
  );

  const handleMoveToBacklog = useCallback(
    (target: LifeTask) => {
      if (readOnly || sharedBadgeByTaskId.has(target.id)) return;
      handlePatchTask(target.id, {
        startDate: undefined,
        dueDate: undefined,
        startAt: undefined,
        endAt: undefined,
        scheduledTime: undefined,
        isAllDay: true,
      });
      toast.success('تم نقل المهمة إلى قائمة الانتظار');
    },
    [readOnly, sharedBadgeByTaskId, handlePatchTask]
  );

  // Resize handler supporting live 0ms preview and commit on pointer-up
  const handleResizeTaskEnd = useCallback(
    (taskId: string, patch: Partial<LifeTask>, commit: boolean) => {
      if (readOnly || sharedBadgeByTaskId.has(taskId)) return;
      if (!commit) {
        setTasks((prev) =>
          prev.map((t) => {
            if (t.id !== taskId) return t;
            if (!preResizeSnapshotRef.current.has(taskId)) {
              preResizeSnapshotRef.current.set(taskId, t);
            }
            return { ...t, ...patch };
          })
        );
        return;
      }

      let prevTask = preResizeSnapshotRef.current.get(taskId);
      preResizeSnapshotRef.current.delete(taskId);

      let updatedTask: LifeTask | undefined;
      setTasks((prev) =>
        prev.map((t) => {
          if (t.id !== taskId) return t;
          if (!prevTask) prevTask = t;
          updatedTask = { ...t, ...patch, updatedAt: new Date().toISOString() };
          return updatedTask;
        })
      );

      if (!updatedTask) return;
      void persistTask(updatedTask)
        .then(() => onTasksChanged?.())
        .catch(() => {
          if (prevTask) {
            setTasks((prev) => prev.map((t) => (t.id === taskId ? prevTask! : t)));
          }
          toast.error('تعذر حفظ المدة الجديدة');
        });
    },
    [readOnly, sharedBadgeByTaskId, persistTask, onTasksChanged]
  );

  const handleOpenTaskInternal = useCallback(
    (task: LifeTask) => {
      const badgeLabel = sharedBadgeByTaskId.get(task.id);
      if (badgeLabel) {
        setViewingSharedTask({ task, badgeLabel });
        return;
      }
      if (onOpenTask) {
        const handled = onOpenTask(task);
        if (handled === false) {
          if (readOnly) setViewingSharedTask({ task });
          else setEditingTask(task);
        }
      } else if (readOnly) {
        setViewingSharedTask({ task });
      } else {
        setEditingTask(task);
      }
    },
    [sharedBadgeByTaskId, onOpenTask, readOnly]
  );

  const handleContextMenuInternal = useCallback(
    (task: LifeTask, x: number, y: number) => {
      if (readOnly || sharedBadgeByTaskId.has(task.id)) return;
      setContextMenuState({ task, x, y });
    },
    [readOnly, sharedBadgeByTaskId]
  );

  const handleQuickCreateAtDay = useCallback(
    (dateStr: string, x: number, y: number) => {
      if (readOnly) return;
      setQuickCreateAnchor({
        x,
        y,
        startDate: dateStr,
        dueDate: dateStr,
        isAllDay: true,
        itemType: 'task',
      });
    },
    [readOnly]
  );

  const handleSlotRangeSelect = useCallback(
    (params: {
      dateStr: string;
      startMinutes: number;
      endMinutes: number;
      x: number;
      y: number;
    }) => {
      if (readOnly) return;
      setQuickCreateAnchor({
        x: params.x,
        y: params.y,
        startDate: params.dateStr,
        dueDate: params.dateStr,
        isAllDay: false,
        startMinutes: params.startMinutes,
        endMinutes: params.endMinutes,
        itemType: 'task',
      });
    },
    [readOnly]
  );

  // Filter helpers
  const handleChangeFilters = useCallback(
    (next: CalendarFilterState) => updateDraftConfig({ filters: next }),
    [updateDraftConfig]
  );

  const handleSaveFilter = useCallback(
    (name: string) => {
      const nextFilter: CalendarSavedFilter = {
        id: `cf_${Date.now()}`,
        name,
        filters: { ...draftConfig.filters },
      };
      updateDraftConfig({ savedFilters: [...draftConfig.savedFilters, nextFilter] });
      toast.success(`تم حفظ الفلتر "${name}"`);
    },
    [draftConfig.filters, draftConfig.savedFilters, updateDraftConfig]
  );

  const handleDeleteSavedFilter = useCallback(
    (id: string) => {
      updateDraftConfig({
        savedFilters: draftConfig.savedFilters.filter((sf) => sf.id !== id),
      });
    },
    [draftConfig.savedFilters, updateDraftConfig]
  );

  const handleApplySavedFilter = useCallback(
    (sf: CalendarSavedFilter) => {
      updateDraftConfig({ filters: { ...sf.filters } });
    },
    [updateDraftConfig]
  );

  const handleResetFilters = useCallback(() => {
    updateDraftConfig({
      filters: {
        spaces: [],
        statuses: [],
        priorities: [],
        itemTypes: [],
        tags: [],
        assigneeMode: 'all',
        showArchived: false,
        searchQuery: '',
      },
    });
  }, [updateDraftConfig]);

  // Unified Drag & Drop
  const handleDragStart = (event: DragStartEvent) => {
    setQuickCreateAnchor(null);
    setContextMenuState(null);
    if (readOnly) return;
    const task = event.active.data.current?.task as LifeTask | undefined;
    if (task && !sharedBadgeByTaskId.has(task.id)) setActiveDragTask(task);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragTask(null);
    if (readOnly) return;
    const { active, over } = event;
    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);

    const draggedTask = active.data.current?.task as LifeTask | undefined;
    const taskId =
      draggedTask?.id ??
      (activeId.startsWith('backlog:')
        ? activeId.slice('backlog:'.length)
        : activeId.startsWith('task:')
        ? activeId.slice('task:'.length).split(':')[0]
        : activeId.startsWith('timed:')
        ? activeId.slice('timed:'.length).split(':')[0]
        : null);

    if (!taskId || sharedBadgeByTaskId.has(taskId)) return;
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    const isFromBacklog = activeId.startsWith('backlog:');

    if (overId.startsWith('day:')) {
      const targetDateStr = overId.slice('day:'.length);
      if (isFromBacklog || !getTaskDateRange(task)) {
        handlePatchTask(task.id, buildAllDayDatePatch(targetDateStr, targetDateStr));
        return;
      }
      const range = getTaskDateRange(task)!;
      const delta = diffDaysStr(range.startDate, targetDateStr);
      if (delta === 0) return;
      handlePatchTask(task.id, shiftTaskByDays(task, delta));
      return;
    }

    if (overId.startsWith('slot:')) {
      const parts = overId.split(':');
      const targetDateStr = parts[1];
      const hour = Number(parts[2] ?? 9);
      const startMinutes = Math.max(0, Math.min(23 * 60, hour * 60));

      let durationMinutes = 60;
      if (!isTaskAllDay(task) && task.startAt && task.endAt) {
        const ms = new Date(task.endAt).getTime() - new Date(task.startAt).getTime();
        if (Number.isFinite(ms) && ms > 0) {
          durationMinutes = Math.max(15, Math.min(720, Math.round(ms / 60_000)));
        }
      } else if (task.estimatedMinutes && task.estimatedMinutes > 0) {
        durationMinutes = Math.max(15, Math.min(720, task.estimatedMinutes));
      }

      const endMinutes = Math.min(1440, startMinutes + durationMinutes);
      handlePatchTask(task.id, buildTimedSlotPatch(targetDateStr, startMinutes, endMinutes));
    }
  };

  const handleVisibleMonthChange = useCallback((monthAnchorDateStr: string) => {
    setAnchorDateStr(monthAnchorDateStr);
  }, []);

  const handleToggleFocus = useCallback(
    (task: LifeTask) => {
      if (readOnly || hasExternalData || sharedBadgeByTaskId.has(task.id)) return;
      if (activeFocus.focusedTaskId === task.id) {
        void pauseActiveFocus()
          .then(async () => {
            toast.success('تم إيقاف جلسة التركيز وحفظ الوقت');
            const data = await loadCalendarData({ mode, spaceId });
            setTasks(data.tasks);
            setProjects(data.projects);
            onTasksChanged?.();
          })
          .catch(() => toast.error('تعذر إيقاف جلسة التركيز'));
      } else {
        void startTaskFocus(task.id)
          .then(async () => {
            toast.success('بدأت جلسة التركيز ⚡');
            const data = await loadCalendarData({ mode, spaceId });
            setTasks(data.tasks);
            setProjects(data.projects);
            onTasksChanged?.();
          })
          .catch(() => toast.error('تعذر بدء جلسة التركيز'));
      }
    },
    [readOnly, hasExternalData, sharedBadgeByTaskId, activeFocus.focusedTaskId, mode, spaceId, onTasksChanged]
  );

  const handleToggleRestDay = useCallback(
    (dateStr: string) => {
      if (readOnly) return;
      setDraftConfig((prev) => {
        const current = Array.isArray(prev.restDays) ? prev.restDays : [];
        const exists = current.includes(dateStr);
        const next = exists ? current.filter((d) => d !== dateStr) : [...current, dateStr];
        toast.success(exists ? 'تم إلغاء يوم الراحة' : 'تم تحديد اليوم كيوم راحة 🌴');
        return { ...prev, restDays: next };
      });
    },
    [readOnly]
  );

  const handleToggleContextLayer = useCallback((layer: keyof CalendarContextLayers) => {
    setDraftConfig((prev) => {
      const cur = prev.contextLayers ?? { prayers: false, workouts: false, milestones: false };
      return {
        ...prev,
        contextLayers: {
          ...cur,
          [layer]: !cur[layer],
        },
      };
    });
  }, []);

  const activeFilterCount = useMemo(
    () => countActiveCalendarFilters(draftConfig.filters),
    [draftConfig.filters]
  );

  // Sync Calendar floating-pill metadata and actions when hosted inside /work mobile bar
  useEffect(() => {
    if (!hideMobileActionBar) return;
    window.dispatchEvent(
      new CustomEvent('work:calendar-state', {
        detail: {
          filterCount: activeFilterCount,
          backlogCount: unscheduledCount,
          searchQuery: draftConfig.filters.searchQuery,
        },
      })
    );
  }, [hideMobileActionBar, activeFilterCount, unscheduledCount, draftConfig.filters.searchQuery]);

  useEffect(() => {
    if (!hideMobileActionBar) return;
    const handleCalendarAction = (evt: Event) => {
      const detail = (evt as CustomEvent<{
        type: 'open-filters' | 'open-customize' | 'open-backlog' | 'go-today' | 'search' | 'add-task';
        query?: string;
      }>).detail;
      if (!detail) return;
      switch (detail.type) {
        case 'open-filters':
          setMobileFilterOpen(true);
          break;
        case 'open-customize':
          setCustomizeOpen(true);
          break;
        case 'open-backlog':
          setBacklogOpen((v) => !v);
          break;
        case 'go-today':
          setAnchorDateStr(todayStr);
          setSelectedMobileDate(todayStr);
          setNavigationNonce((n) => n + 1);
          break;
        case 'search':
          handleChangeFilters({
            ...draftConfig.filters,
            searchQuery: detail.query ?? '',
          });
          break;
        case 'add-task':
          if (!readOnly) {
            setFullCreateState({
              open: true,
              itemType: 'task',
              initialDate:
                draftConfig.viewMode === 'month' ? selectedMobileDate : anchorDateStr,
            });
          }
          break;
      }
    };
    window.addEventListener('work:calendar-action', handleCalendarAction);
    return () => window.removeEventListener('work:calendar-action', handleCalendarAction);
  }, [
    hideMobileActionBar,
    todayStr,
    draftConfig.filters,
    draftConfig.viewMode,
    selectedMobileDate,
    anchorDateStr,
    readOnly,
    handleChangeFilters,
  ]);

  const isOverlayOpen = Boolean(quickCreateAnchor || contextMenuState);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={calendarCollisionDetection}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div
        dir={dir}
        className={`flex flex-col w-full h-[calc(100dvh-168px)] md:h-[calc(100vh-124px)] min-h-[480px] rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-primary)] overflow-hidden shadow-sm font-tajawal ${className}`}
      >
        <CalendarToolbar
          mode={mode}
          periodTitle={periodTitle}
          anchorDateStr={anchorDateStr}
          dir={dir}
          config={draftConfig}
          isDirty={isDirty}
          readOnly={readOnly}
          toolbarExtra={toolbarExtra}
          unscheduledCount={unscheduledCount}
          backlogOpen={backlogOpen}
          availableTags={availableTags}
          assigneeCounts={assigneeCounts}
          onNavigate={(dir) => {
            setAnchorDateStr((prev) => navigateAnchorDate(prev, draftConfig.viewMode, dir));
            setNavigationNonce((n) => n + 1);
          }}
          onJumpToDate={(dateStr) => {
            setAnchorDateStr(dateStr);
            setSelectedMobileDate(dateStr);
            setNavigationNonce((n) => n + 1);
          }}
          onGoToday={() => {
            setAnchorDateStr(todayStr);
            setSelectedMobileDate(todayStr);
            setNavigationNonce((n) => n + 1);
          }}
          onChangeViewMode={(vm: CalendarViewMode) => {
            updateDraftConfig({ viewMode: vm });
            if (vm === 'month') setNavigationNonce((n) => n + 1);
          }}
          onSaveView={handleSaveView}
          onDiscardView={handleDiscardView}
          onChangeFilters={handleChangeFilters}
          onSaveFilter={handleSaveFilter}
          onDeleteSavedFilter={handleDeleteSavedFilter}
          onApplySavedFilter={handleApplySavedFilter}
          onResetFilters={handleResetFilters}
          onToggleClosed={() =>
            updateDraftConfig({ showClosed: !draftConfig.showClosed })
          }
          onOpenCustomize={() => setCustomizeOpen(true)}
          onOpenFullCreate={(itemType = 'task') =>
            setFullCreateState({
              open: true,
              itemType,
              initialDate:
                isMobile && draftConfig.viewMode === 'month'
                  ? selectedMobileDate
                  : anchorDateStr,
            })
          }
          onToggleBacklog={() => setBacklogOpen((v) => !v)}
          onToggleContextLayer={mode === 'global' ? handleToggleContextLayer : undefined}
        />

        <div className="flex-1 flex min-h-0 overflow-hidden relative">
          {loading ? (
            <div className="flex-1 flex items-center justify-center text-xs font-bold text-[var(--cu-text-muted)]">
              جارٍ تحميل التقويم...
            </div>
          ) : draftConfig.viewMode === 'schedule' ? (
            <CalendarScheduleView
              anchorDateStr={anchorDateStr}
              todayStr={todayStr}
              tasks={filteredTasks}
              config={draftConfig}
              mode={mode}
              readOnly={readOnly}
              sharedBadgeByTaskId={sharedBadgeByTaskId}
              focusedTaskId={activeFocus.focusedTaskId}
              elapsedSeconds={elapsedSeconds}
              onToggleFocus={hasExternalData || readOnly ? undefined : handleToggleFocus}
              onOpenTask={handleOpenTaskInternal}
              onTaskContextMenu={handleContextMenuInternal}
              onQuickCreateForDate={(dateStr) => {
                if (readOnly) return;
                setFullCreateState({
                  open: true,
                  itemType: 'task',
                  initialDate: dateStr,
                });
              }}
              onAdvanceWindow={(nextAnchor) => {
                setAnchorDateStr(nextAnchor);
                setSelectedMobileDate(nextAnchor);
              }}
            />
          ) : isMobile && draftConfig.viewMode === 'month' ? (
            <CalendarMobileMonthView
              anchorDateStr={anchorDateStr}
              selectedDateStr={selectedMobileDate}
              todayStr={todayStr}
              tasks={filteredTasks}
              config={draftConfig}
              mode={mode}
              readOnly={readOnly}
              sharedBadgeByTaskId={sharedBadgeByTaskId}
              focusedTaskId={activeFocus.focusedTaskId}
              elapsedSeconds={elapsedSeconds}
              onToggleFocus={hasExternalData || readOnly ? undefined : handleToggleFocus}
              onSelectDate={(dateStr, navigateMonth) => {
                setSelectedMobileDate(dateStr);
                if (navigateMonth) {
                  setAnchorDateStr(dateStr);
                }
              }}
              onOpenTask={handleOpenTaskInternal}
              onTaskContextMenu={handleContextMenuInternal}
              onQuickCreateForDate={(dateStr) => {
                if (readOnly) return;
                setFullCreateState({
                  open: true,
                  itemType: 'task',
                  initialDate: dateStr,
                });
              }}
            />
          ) : draftConfig.viewMode === 'month' ? (
            <CalendarMonthGrid
              anchorDateStr={anchorDateStr}
              navigationNonce={navigationNonce}
              todayStr={todayStr}
              dir={dir}
              tasks={filteredTasks}
              config={draftConfig}
              mode={mode}
              projectMap={projectMap}
              workstreamMap={workstreamMap}
              readOnly={readOnly}
              sharedBadgeByTaskId={sharedBadgeByTaskId}
              isOverlayOpen={isOverlayOpen}
              focusedTaskId={activeFocus.focusedTaskId}
              elapsedSeconds={elapsedSeconds}
              contextData={contextData}
              onToggleFocus={hasExternalData || readOnly ? undefined : handleToggleFocus}
              onToggleRestDay={readOnly ? undefined : handleToggleRestDay}
              onVisibleMonthChange={handleVisibleMonthChange}
              onNavigateMonth={(dir) => {
                setAnchorDateStr((prev) => navigateAnchorDate(prev, 'month', dir));
                setNavigationNonce((n) => n + 1);
              }}
              onQuickCreateAt={handleQuickCreateAtDay}
              onOpenTask={handleOpenTaskInternal}
              onTaskContextMenu={handleContextMenuInternal}
              onResizeTaskEnd={handleResizeTaskEnd}
            />
          ) : (
            <CalendarTimeGrid
              anchorDateStr={anchorDateStr}
              todayStr={todayStr}
              tasks={filteredTasks}
              config={draftConfig}
              mode={mode}
              viewMode={draftConfig.viewMode}
              readOnly={readOnly}
              sharedBadgeByTaskId={sharedBadgeByTaskId}
              isOverlayOpen={isOverlayOpen}
              focusedTaskId={activeFocus.focusedTaskId}
              elapsedSeconds={elapsedSeconds}
              contextData={contextData}
              onToggleFocus={hasExternalData || readOnly ? undefined : handleToggleFocus}
              onToggleRestDay={readOnly ? undefined : handleToggleRestDay}
              onOpenTask={handleOpenTaskInternal}
              onTaskContextMenu={handleContextMenuInternal}
              onSlotRangeSelect={handleSlotRangeSelect}
              onResizeTaskEnd={handleResizeTaskEnd}
            />
          )}

          {!readOnly && (
            <CalendarBacklogSidebar
              open={backlogOpen}
              onClose={() => setBacklogOpen(false)}
              tasks={tasks}
              mode={mode}
              todayStr={todayStr}
              dir={dir}
              excludeRecurring={excludeRecurring}
              excludeLegacyShopping={excludeLegacyShopping}
              homeCategoryFilter={homeCategoryFilter}
              onOpenTask={handleOpenTaskInternal}
              onTaskContextMenu={handleContextMenuInternal}
            />
          )}
        </div>

        {/* Mobile Bottom Action Bar (hidden when hosted inside /work floating ClickUp pill) */}
        {isMobile && !hideMobileActionBar && (
          <div className="shrink-0 bg-[var(--cu-bg-surface)] border-t border-[var(--cu-border)]">
            {mobileSearchOpen && (
              <div className="px-2.5 pt-2 pb-1 flex items-center gap-1.5 border-b border-[var(--cu-border)]">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-[var(--cu-text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={draftConfig.filters.searchQuery}
                    onChange={(e) =>
                      handleChangeFilters({
                        ...draftConfig.filters,
                        searchQuery: e.target.value,
                      })
                    }
                    placeholder="بحث في المهام..."
                    autoFocus
                    className="w-full h-8 ps-8 pe-7 rounded-lg border border-[var(--cu-accent)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none"
                  />
                  {draftConfig.filters.searchQuery && (
                    <button
                      type="button"
                      onClick={() =>
                        handleChangeFilters({ ...draftConfig.filters, searchQuery: '' })
                      }
                      aria-label="مسح النص"
                      className="absolute end-2 top-1/2 -translate-y-1/2 text-[var(--cu-text-muted)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    handleChangeFilters({ ...draftConfig.filters, searchQuery: '' });
                    setMobileSearchOpen(false);
                  }}
                  className="h-8 px-2.5 rounded-lg text-[11px] font-bold text-[var(--cu-text-secondary)] cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            )}

            <div className="h-14 px-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {/* Search Toggle */}
                <button
                  type="button"
                  onClick={() => setMobileSearchOpen((v) => !v)}
                  aria-label="بحث"
                  className={`w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                    mobileSearchOpen || draftConfig.filters.searchQuery
                      ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                      : 'text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)]'
                  }`}
                >
                  <Search className="w-[18px] h-[18px]" />
                </button>

                {/* Backlog Toggle with badge */}
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => setBacklogOpen((v) => !v)}
                    aria-label="غير المجدولة"
                    className={`relative w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                      backlogOpen
                        ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                        : 'text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)]'
                    }`}
                  >
                    <Inbox className="w-[18px] h-[18px]" />
                    {unscheduledCount > 0 && (
                      <span className="absolute top-1 end-1 min-w-4 h-4 px-1 rounded-full bg-[var(--cu-accent)] text-[var(--space-primary-fg,#ffffff)] text-[9px] font-mono font-extrabold flex items-center justify-center leading-none">
                        {unscheduledCount > 99 ? '99+' : unscheduledCount}
                      </span>
                    )}
                  </button>
                )}

                {/* Customize vaul Drawer */}
                <button
                  type="button"
                  onClick={() => setCustomizeOpen(true)}
                  aria-label="تخصيص"
                  className="w-10 h-10 rounded-xl text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <SlidersHorizontal className="w-[18px] h-[18px]" />
                </button>

                {/* Filter Popover */}
                <CalendarFilterPopover
                  mode={mode}
                  filters={draftConfig.filters}
                  savedFilters={draftConfig.savedFilters}
                  availableTags={availableTags}
                  onChangeFilters={handleChangeFilters}
                  onSaveFilter={handleSaveFilter}
                  onDeleteSavedFilter={handleDeleteSavedFilter}
                  onApplySavedFilter={handleApplySavedFilter}
                  onResetFilters={handleResetFilters}
                  popoverSide="top"
                  popoverAlign="center"
                  trigger={
                    <button
                      type="button"
                      aria-label="فلترة"
                      className={`relative w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                        activeFilterCount > 0
                          ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                          : 'text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)]'
                      }`}
                    >
                      <Filter className="w-[18px] h-[18px]" />
                      {activeFilterCount > 0 && (
                        <span className="absolute top-1.5 end-1.5 min-w-4 h-4 px-1 rounded-full bg-[var(--cu-accent)] text-[var(--space-primary-fg,#ffffff)] text-[9px] font-mono font-extrabold flex items-center justify-center leading-none">
                          {activeFilterCount}
                        </span>
                      )}
                    </button>
                  }
                />
              </div>

              {/* Prominent Circular + Button */}
              {!readOnly && (
                <button
                  type="button"
                  onClick={() =>
                    setFullCreateState({
                      open: true,
                      itemType: 'task',
                      initialDate:
                        draftConfig.viewMode === 'month' ? selectedMobileDate : anchorDateStr,
                    })
                  }
                  aria-label="إضافة مهمة"
                  className="size-10 rounded-full bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-[var(--space-primary-fg,#ffffff)] shadow-md flex items-center justify-center cursor-pointer active:scale-95 transition-all shrink-0"
                >
                  <Plus className="w-5 h-5 stroke-[2.5]" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Portaled DragOverlay centered exactly under pointer (fixes RTL offset completely!) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <DragOverlay
            modifiers={[snapOverlayToCursor]}
            dropAnimation={null}
            zIndex={300}
          >
            {activeDragTask ? (
              <div
                dir={dir}
                style={{
                  backgroundColor: `color-mix(in srgb, ${getTaskAccentColor(activeDragTask, draftConfig.colorBy)} 24%, var(--cu-bg-elevated))`,
                  borderColor: `color-mix(in srgb, ${getTaskAccentColor(activeDragTask, draftConfig.colorBy)} 68%, transparent)`,
                  borderInlineStartColor: getTaskAccentColor(activeDragTask, draftConfig.colorBy),
                }}
                className="px-2.5 py-1.5 rounded-lg border border-s-[3.5px] text-[var(--cu-text-primary)] shadow-2xl text-xs font-extrabold w-[210px] flex items-center gap-1.5 opacity-95 font-tajawal pointer-events-none"
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: getTaskAccentColor(activeDragTask, draftConfig.colorBy) }}
                />
                <span className="truncate">{activeDragTask.title}</span>
              </div>
            ) : null}
          </DragOverlay>,
          document.body
        )}

      {/* SINGLE SHARED Quick Create Popover */}
      {!readOnly && quickCreateAnchor && (
        <Suspense fallback={null}>
          <CalendarQuickCreatePopover
            anchor={quickCreateAnchor}
            mode={mode}
            defaultSpaceId={defaultSpaceId}
            defaultHomeKind={defaultHomeKind}
            defaultProjectId={projectId}
            defaultWorkstreamId={workstreamId}
            projects={projects}
            workstreams={workstreams}
            plans={plans}
            milestones={milestones}
            onClose={() => setQuickCreateAnchor(null)}
            onCreate={handleCreateTask}
          />
        </Suspense>
      )}

      {/* SINGLE SHARED Right-Click Context Menu */}
      {!readOnly && contextMenuState && (
        <Suspense fallback={null}>
          <CalendarTaskContextMenu
            state={contextMenuState}
            focusedTaskId={activeFocus.focusedTaskId}
            onClose={() => setContextMenuState(null)}
            onOpenTask={handleOpenTaskInternal}
            onPatchTask={handlePatchTask}
            onDuplicate={handleDuplicateTask}
            onMoveToBacklog={handleMoveToBacklog}
            onDelete={handleDeleteTask}
            onToggleFocus={hasExternalData ? undefined : handleToggleFocus}
          />
        </Suspense>
      )}

      {/* Full Create Modal */}
      {!readOnly && fullCreateState.open && (
        <Suspense fallback={null}>
          <CalendarFullCreateModal
            open={fullCreateState.open}
            initialItemType={fullCreateState.itemType}
            initialDate={fullCreateState.initialDate ?? anchorDateStr}
            mode={mode}
            defaultSpaceId={defaultSpaceId}
            defaultHomeKind={defaultHomeKind}
            defaultProjectId={projectId}
            defaultWorkstreamId={workstreamId}
            projects={projects}
            workstreams={workstreams}
            plans={plans}
            milestones={milestones}
            onClose={() => setFullCreateState((prev) => ({ ...prev, open: false }))}
            onCreate={handleCreateTask}
          />
        </Suspense>
      )}

      {/* Mobile Filter Bottom Sheet (used by /work floating pill) */}
      <ResponsiveOverlay
        open={mobileFilterOpen}
        onOpenChange={setMobileFilterOpen}
        dir={dir}
        kind="details"
        title="تصفية التقويم"
        bodyClassName="py-3"
      >
        <CalendarFilterBody
          mode={mode}
          filters={draftConfig.filters}
          savedFilters={draftConfig.savedFilters}
          availableTags={availableTags}
          onChangeFilters={handleChangeFilters}
          onSaveFilter={handleSaveFilter}
          onDeleteSavedFilter={handleDeleteSavedFilter}
          onApplySavedFilter={handleApplySavedFilter}
          onResetFilters={handleResetFilters}
        />
      </ResponsiveOverlay>

      {/* Customize Drawer */}
      {customizeOpen && (
        <Suspense fallback={null}>
          <CalendarCustomizeDrawer
            open={customizeOpen}
            onOpenChange={setCustomizeOpen}
            config={draftConfig}
            onUpdateConfig={updateDraftConfig}
            onResetDefaults={handleResetDefaults}
          />
        </Suspense>
      )}

      {/* Built-in Edit Dialog (fallback when onOpenTask is omitted or returns false) */}
      {!readOnly && (
        <BuiltinTaskEditDialog
          task={editingTask}
          mode={mode}
          plans={plans}
          milestones={milestones}
          onClose={() => setEditingTask(null)}
          onSave={handlePatchTask}
          onDelete={handleDeleteTask}
        />
      )}

      {/* Read-only Info Dialog for shared / read-only tasks */}
      <ReadOnlySharedTaskDialog
        task={viewingSharedTask?.task ?? null}
        badgeLabel={viewingSharedTask?.badgeLabel}
        dir={dir}
        onClose={() => setViewingSharedTask(null)}
      />
    </DndContext>
  );
};
