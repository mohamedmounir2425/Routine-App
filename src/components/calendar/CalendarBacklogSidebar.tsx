import React, { memo, useMemo, useState } from 'react';
import { useDraggable } from '@dnd-kit/core';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar,
  Flag,
  GripVertical,
  Repeat,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import type { LifeTask } from '../../types/tasks';
import {
  CAL_PRIORITY_MAP,
  CAL_STATUS_MAP,
  SPACE_META,
  formatEstimateCompact,
  getBacklogTasks,
  isHomeMaintenanceTask,
  isHomeRoutineTask,
  normalizeCalStatus,
  type BacklogFilterMode,
  type HomeCalendarCategoryFilter,
} from './calendarAdapter';
import { CalendarSelectDropdown } from './CalendarFormControls';

interface BacklogTaskItemProps {
  task: LifeTask;
  mode: 'space' | 'global';
  onOpenTask: (task: LifeTask) => void;
  onContextMenu: (task: LifeTask, x: number, y: number) => void;
}

const BacklogTaskItem = memo<BacklogTaskItemProps>(
  ({ task, mode, onOpenTask, onContextMenu }) => {
    const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
      id: `backlog:${task.id}`,
      data: { kind: 'backlog', task },
    });

    const statusMeta = CAL_STATUS_MAP[normalizeCalStatus(task)];
    const priorityMeta = CAL_PRIORITY_MAP[task.priority];
    const spaceMeta = SPACE_META[task.spaceId];
    const estLabel = formatEstimateCompact(task.estimatedMinutes);

    return (
      <div
        ref={setNodeRef}
        {...listeners}
        {...attributes}
        onClick={() => onOpenTask(task)}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onContextMenu(task, e.clientX, e.clientY);
        }}
        title="اسحب من أي مكان إلى التقويم للجدولة"
        className={`group flex items-start gap-1.5 px-2 py-2 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:border-[var(--cu-accent-border)] hover:bg-[var(--cu-bg-surface-hover)] cursor-grab active:cursor-grabbing touch-manipulation transition-all select-none ${
          isDragging ? 'opacity-35 scale-[0.98]' : ''
        }`}
      >
        <span className="mt-0.5 text-[var(--cu-text-muted)] group-hover:text-[var(--cu-accent)] shrink-0 transition-colors">
          <GripVertical className="w-3.5 h-3.5" />
        </span>

        <div className="min-w-0 flex-1 space-y-1 text-start">
          <div className="flex items-start gap-1.5">
            <span
              className="w-2 h-2 rounded-full mt-1 shrink-0"
              style={{ backgroundColor: statusMeta.color }}
              title={statusMeta.labelAr}
            />
            <span className="text-[11px] font-bold text-[var(--cu-text-primary)] leading-snug line-clamp-2 break-words">
              {task.title}
            </span>
          </div>

          <div className="flex items-center flex-wrap gap-1.5 ps-3.5">
            {mode === 'global' && spaceMeta && (
              <span
                className="px-1.5 py-0.5 rounded text-[9px] font-bold inline-flex items-center gap-1"
                style={{ backgroundColor: spaceMeta.softBg, color: spaceMeta.color }}
              >
                <span className="w-1 h-1 rounded-full" style={{ backgroundColor: spaceMeta.color }} />
                {spaceMeta.labelAr}
              </span>
            )}
            {task.spaceId === 'home' && isHomeMaintenanceTask(task) && (
              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[9px] font-bold inline-flex items-center gap-0.5">
                <Wrench className="w-2.5 h-2.5" />
                صيانة
              </span>
            )}
            {isHomeRoutineTask(task) && (
              <span className="px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-600 dark:text-violet-300 text-[9px] font-bold inline-flex items-center gap-0.5">
                <Repeat className="w-2.5 h-2.5" />
                روتين
              </span>
            )}
            <Flag
              className="w-3 h-3 shrink-0"
              style={{ color: priorityMeta.color, fill: priorityMeta.color }}
              aria-label={priorityMeta.labelAr}
            />
            {estLabel && (
              <span className="text-[9px] font-mono text-[var(--cu-text-muted)]">
                {estLabel}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }
);
BacklogTaskItem.displayName = 'BacklogTaskItem';

interface CalendarBacklogSidebarProps {
  open: boolean;
  onClose: () => void;
  tasks: LifeTask[];
  mode: 'space' | 'global';
  todayStr: string;
  dir?: 'ltr' | 'rtl';
  excludeRecurring?: boolean;
  excludeLegacyShopping?: boolean;
  homeCategoryFilter?: HomeCalendarCategoryFilter;
  onOpenTask: (task: LifeTask) => void;
  onTaskContextMenu: (task: LifeTask, x: number, y: number) => void;
}

const BACKLOG_FILTER_OPTIONS: Array<{ value: BacklogFilterMode; label: string }> = [
  { value: 'unscheduled', label: 'غير مجدولة' },
  { value: 'overdue', label: 'متأخرة' },
  { value: 'all_active', label: 'كل النشطة' },
];

export const CalendarBacklogSidebar: React.FC<CalendarBacklogSidebarProps> = ({
  open,
  onClose,
  tasks,
  mode,
  todayStr,
  dir = 'rtl',
  excludeRecurring = false,
  excludeLegacyShopping = false,
  homeCategoryFilter = 'all',
  onOpenTask,
  onTaskContextMenu,
}) => {
  const [filterMode, setFilterMode] = useState<BacklogFilterMode>('unscheduled');
  const [searchQuery, setSearchQuery] = useState('');

  const backlogTasks = useMemo(
    () =>
      getBacklogTasks(tasks, filterMode, todayStr, searchQuery, {
        excludeRecurring,
        excludeLegacyShopping,
        homeCategoryFilter,
      }),
    [tasks, filterMode, todayStr, searchQuery, excludeRecurring, excludeLegacyShopping, homeCategoryFilter]
  );

  const panelBody = (
    <div
      dir={dir}
      className="flex flex-col h-full w-full bg-[var(--cu-bg-sidebar)] text-[var(--cu-text-primary)] font-['Tajawal']"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-[var(--cu-border)] shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-xs font-extrabold truncate">مهام الانتظار</span>
          <span className="px-1.5 py-0.5 rounded-full bg-[var(--cu-bg-surface)] border border-[var(--cu-border)] text-[10px] font-mono font-bold text-[var(--cu-text-secondary)]">
            {backlogTasks.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق لوحة الانتظار"
          className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Filter & Search */}
      <div className="p-2.5 space-y-2 border-b border-[var(--cu-border)] shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--cu-text-muted)] absolute start-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث في المهام..."
            className="w-full h-7 ps-7 pe-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[11px] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)]"
          />
        </div>

        <CalendarSelectDropdown<BacklogFilterMode>
          value={filterMode}
          onChange={setFilterMode}
          options={BACKLOG_FILTER_OPTIONS}
          className="w-full h-7 text-[11px]"
        />
      </div>

      {/* Draggable List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {backlogTasks.length === 0 ? (
          <div className="py-8 px-3 text-center text-[11px] text-[var(--cu-text-muted)]">
            {filterMode === 'unscheduled'
              ? 'رائع! لا توجد مهام غير مجدولة.'
              : filterMode === 'overdue'
              ? 'لا توجد مهام متأخرة 🎉'
              : 'لا توجد مهام مطابقة.'}
          </div>
        ) : (
          backlogTasks.map((task) => (
            <BacklogTaskItem
              key={task.id}
              task={task}
              mode={mode}
              onOpenTask={onOpenTask}
              onContextMenu={onTaskContextMenu}
            />
          ))
        )}
      </div>

      {/* External Calendars placeholder */}
      <div className="p-2.5 border-t border-[var(--cu-border)] bg-[var(--cu-bg-surface)]/50 shrink-0 space-y-1.5">
        <div className="text-[10px] font-extrabold text-[var(--cu-text-muted)] flex items-center gap-1">
          <Calendar className="w-3 h-3" />
          التقويمات الخارجية
        </div>
        {[
          { name: 'Google Calendar', color: '#4285F4' },
          { name: 'Microsoft Outlook', color: '#0078D4' },
        ].map((ext) => (
          <div
            key={ext.name}
            className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)]"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: ext.color }}
              />
              <span className="text-[10px] font-bold text-[var(--cu-text-secondary)] truncate">
                {ext.name}
              </span>
            </div>
            <span className="px-1.5 py-0.5 rounded bg-[var(--cu-bg-column)] text-[9px] font-bold text-[var(--cu-text-muted)] shrink-0">
              قريباً
            </span>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop animated side panel */}
      <AnimatePresence initial={false}>
        {open && (
          <motion.aside
            key="backlog-desktop"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 264, opacity: 1 }}
            exit={{ width: 0, opacity: 0, pointerEvents: 'none' }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="hidden lg:flex shrink-0 border-s border-[var(--cu-border)] h-full overflow-hidden"
          >
            <div className="w-[264px] shrink-0 h-full">{panelBody}</div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Mobile / Tablet animated overlay drawer */}
      {open && (
        <div
          aria-hidden="true"
          className="lg:hidden fixed inset-0 z-[179] bg-black/35 backdrop-blur-[1px]"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          }}
        />
      )}
      <AnimatePresence>
        {open && (
          <motion.div
            key="backlog-mobile"
            initial={{ x: '-100%', opacity: 0.8 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '-100%', opacity: 0, pointerEvents: 'none' }}
            transformTemplate={({ x }) =>
              x === 0 || x === '0px' || x === '0%' ? 'none' : `translateX(${String(x)})`
            }
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="lg:hidden fixed inset-y-0 end-0 z-[180] w-[min(300px,86vw)] h-full border-s border-[var(--cu-border-strong)] shadow-2xl overflow-hidden"
          >
            {panelBody}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
