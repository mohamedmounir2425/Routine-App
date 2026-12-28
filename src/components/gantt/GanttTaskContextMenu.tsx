import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CalendarCheck,
  CalendarX,
  Copy,
  ExternalLink,
  Flag,
  Pencil,
  Trash2,
  Unlink2,
} from 'lucide-react';
import type { LifeTask, TaskPriority, TaskStatus } from '../../types/tasks';
import {
  CAL_PRIORITY_LIST,
  CAL_STATUS_LIST,
  normalizeCalStatus,
} from './ganttAdapter';

export interface GanttContextMenuState {
  task: LifeTask;
  x: number;
  y: number;
}

interface GanttTaskContextMenuProps {
  menu: GanttContextMenuState | null;
  readOnly?: boolean;
  hasDependencies: boolean;
  onClose: () => void;
  onOpenTask: (task: LifeTask) => void;
  onStartRename: (task: LifeTask) => void;
  onChangeStatus: (task: LifeTask, status: TaskStatus) => void;
  onChangePriority: (task: LifeTask, priority: TaskPriority) => void;
  onScheduleToday: (task: LifeTask) => void;
  onUnschedule: (task: LifeTask) => void;
  onClearDependencies: (task: LifeTask) => void;
  onDuplicate: (task: LifeTask) => void;
  onDelete: (task: LifeTask) => void;
}

export const GanttTaskContextMenu: React.FC<GanttTaskContextMenuProps> = ({
  menu,
  readOnly,
  hasDependencies,
  onClose,
  onOpenTask,
  onStartRename,
  onChangeStatus,
  onChangePriority,
  onScheduleToday,
  onUnschedule,
  onClearDependencies,
  onDuplicate,
  onDelete,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    if (!menu) {
      setPos(null);
      return;
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = menuRef.current?.offsetWidth || 228;
    const height = menuRef.current?.offsetHeight || 320;
    const left = Math.max(8, Math.min(menu.x, vw - width - 8));
    const top = Math.max(8, Math.min(menu.y, vh - height - 8));
    setPos({ left, top });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('mousedown', handleDown, true);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('mousedown', handleDown, true);
    };
  }, [menu, onClose]);

  if (typeof document === 'undefined') return null;

  const currentStatus = menu ? normalizeCalStatus(menu.task) : 'TODO';
  const isScheduled = Boolean(menu?.task.startDate || menu?.task.dueDate);

  return createPortal(
    <AnimatePresence>
      {menu && (
        <motion.div
          ref={menuRef}
          dir="rtl"
          initial={{ opacity: 0, scale: 0.96, y: -4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96 }}
          transition={{ duration: 0.12 }}
          style={{
            left: pos ? pos.left : menu.x,
            top: pos ? pos.top : menu.y,
          }}
          className="fixed z-[260] w-[228px] rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-1.5 font-['Tajawal'] select-none"
          onContextMenu={(e) => e.preventDefault()}
        >
          <div className="px-2 py-1 mb-1 border-b border-[var(--cu-border)] text-[11px] font-extrabold text-[var(--cu-text-secondary)] truncate">
            {menu.task.title}
          </div>

          <button
            type="button"
            onClick={() => {
              onOpenTask(menu.task);
              onClose();
            }}
            className="w-full h-8 px-2 rounded-lg flex items-center gap-2 text-xs font-bold hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[var(--cu-accent)]" />
            <span>فتح التفاصيل</span>
          </button>

          {!readOnly && (
            <>
              <button
                type="button"
                onClick={() => {
                  onStartRename(menu.task);
                  onClose();
                }}
                className="w-full h-8 px-2 rounded-lg flex items-center gap-2 text-xs font-bold hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" />
                <span>إعادة تسمية</span>
              </button>

              <div className="my-1 pt-1 border-t border-[var(--cu-border)]">
                <div className="px-2 pb-1 text-[10px] font-bold text-[var(--cu-text-muted)]">
                  الحالة
                </div>
                <div className="flex flex-wrap gap-1 px-1.5 pb-1">
                  {CAL_STATUS_LIST.map((st) => {
                    const active = st.key === currentStatus;
                    return (
                      <button
                        key={st.key}
                        type="button"
                        onClick={() => {
                          onChangeStatus(menu.task, st.key);
                          onClose();
                        }}
                        className={`h-6 px-2 rounded-md border text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                          active
                            ? 'ring-1 ring-[var(--cu-accent)]'
                            : 'border-[var(--cu-border)] hover:bg-[var(--cu-bg-surface-hover)]'
                        }`}
                        style={
                          active
                            ? {
                                backgroundColor: st.softBg,
                                borderColor: st.color,
                                color: st.color,
                              }
                            : undefined
                        }
                      >
                        <span
                          className="w-2 h-2 rounded-[2px]"
                          style={{ backgroundColor: st.color }}
                        />
                        <span>{st.labelAr}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="my-1 pt-1 border-t border-[var(--cu-border)]">
                <div className="px-2 pb-1 text-[10px] font-bold text-[var(--cu-text-muted)]">
                  الأولوية
                </div>
                <div className="grid grid-cols-3 gap-1 px-1.5 pb-1">
                  {CAL_PRIORITY_LIST.map((pr) => {
                    const active = pr.key === menu.task.priority;
                    return (
                      <button
                        key={pr.key}
                        type="button"
                        onClick={() => {
                          onChangePriority(menu.task, pr.key);
                          onClose();
                        }}
                        className={`h-6 px-1.5 rounded-md border text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
                          active
                            ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)]'
                            : 'border-[var(--cu-border)] hover:bg-[var(--cu-bg-surface-hover)]'
                        }`}
                      >
                        <Flag
                          className="w-2.5 h-2.5 shrink-0"
                          style={{ color: pr.color, fill: pr.color }}
                        />
                        <span>{pr.labelAr}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="my-1 pt-1 border-t border-[var(--cu-border)] space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    onScheduleToday(menu.task);
                    onClose();
                  }}
                  className="w-full h-8 px-2 rounded-lg flex items-center gap-2 text-xs font-bold hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
                >
                  <CalendarCheck className="w-3.5 h-3.5 text-emerald-500" />
                  <span>جدولة اليوم</span>
                </button>

                {isScheduled && (
                  <button
                    type="button"
                    onClick={() => {
                      onUnschedule(menu.task);
                      onClose();
                    }}
                    className="w-full h-8 px-2 rounded-lg flex items-center gap-2 text-xs font-bold hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
                  >
                    <CalendarX className="w-3.5 h-3.5 text-amber-500" />
                    <span>إلغاء الجدولة</span>
                  </button>
                )}

                {hasDependencies && (
                  <button
                    type="button"
                    onClick={() => {
                      onClearDependencies(menu.task);
                      onClose();
                    }}
                    className="w-full h-8 px-2 rounded-lg flex items-center gap-2 text-xs font-bold hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
                  >
                    <Unlink2 className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" />
                    <span>مسح الاعتماديات</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onDuplicate(menu.task);
                    onClose();
                  }}
                  className="w-full h-8 px-2 rounded-lg flex items-center gap-2 text-xs font-bold hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" />
                  <span>تكرار المهمة</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onDelete(menu.task);
                    onClose();
                  }}
                  className="w-full h-8 px-2 rounded-lg flex items-center gap-2 text-xs font-bold text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>حذف المهمة</span>
                </button>
              </div>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
