import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Archive,
  CalendarOff,
  CheckCircle2,
  Copy,
  ExternalLink,
  Flag,
  FolderInput,
  Hash,
  Link2,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Star,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import type { LifeSpaceId } from '../../types/spaces';
import type {
  CalendarItemType,
  LifeTask,
  TaskPriority,
  TaskStatus,
} from '../../types/tasks';
import {
  CAL_ITEM_TYPE_LIST,
  CAL_PRIORITY_LIST,
  CAL_STATUS_LIST,
  SPACE_META,
  SPACE_ORDER,
  normalizeCalItemType,
  normalizeCalStatus,
} from './calendarAdapter';

export interface ContextMenuState {
  task: LifeTask;
  x: number;
  y: number;
}

interface CalendarTaskContextMenuProps {
  state: ContextMenuState | null;
  focusedTaskId?: string | null;
  onClose: () => void;
  onOpenTask: (task: LifeTask) => void;
  onPatchTask: (taskId: string, patch: Partial<LifeTask>) => void;
  onDuplicate: (task: LifeTask) => void;
  onMoveToBacklog: (task: LifeTask) => void;
  onDelete: (task: LifeTask) => void;
  onToggleFocus?: (task: LifeTask) => void;
}

export const CalendarTaskContextMenu: React.FC<CalendarTaskContextMenuProps> = ({
  state,
  focusedTaskId,
  onClose,
  onOpenTask,
  onPatchTask,
  onDuplicate,
  onMoveToBacklog,
  onDelete,
  onToggleFocus,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 });
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState('');

  useEffect(() => {
    setRenaming(false);
    setRenameValue(state?.task.title ?? '');
  }, [state?.task.id, state?.task.title]);

  useLayoutEffect(() => {
    if (!state) return;
    const el = menuRef.current;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = el?.offsetWidth ?? 264;
    const height = el?.offsetHeight ?? 400;
    const pad = 10;

    let left = state.x;
    let top = state.y;
    if (left + width + pad > vw) left = Math.max(pad, vw - width - pad);
    if (top + height + pad > vh) top = Math.max(pad, vh - height - pad);
    if (left < pad) left = pad;
    if (top < pad) top = pad;
    setPos({ left, top });
  }, [state, renaming]);

  useEffect(() => {
    if (!state) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, [state, onClose]);

  if (typeof document === 'undefined') return null;

  const task = state?.task ?? null;
  const currentStatus = task ? normalizeCalStatus(task) : 'TODO';
  const currentType = task ? normalizeCalItemType(task) : 'task';
  const isDone = currentStatus === 'DONE';

  const copyText = (text: string, msg: string) => {
    void navigator.clipboard
      ?.writeText(text)
      .then(() => toast.success(msg))
      .catch(() => toast.error('تعذر النسخ'));
    onClose();
  };

  const commitRename = () => {
    if (!task) return;
    const trimmed = renameValue.trim();
    if (trimmed && trimmed !== task.title) {
      onPatchTask(task.id, { title: trimmed });
    }
    onClose();
  };

  return createPortal(
    <>
      {state && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[219] bg-transparent"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          }}
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          }}
        />
      )}
      <AnimatePresence>
        {state && task && (
          <motion.div
            key="calendar-context-menu"
            ref={menuRef}
            dir="rtl"
            role="menu"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97, pointerEvents: 'none' }}
            transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => e.stopPropagation()}
            style={{ left: pos.left, top: pos.top }}
            className="fixed z-[220] w-[268px] max-h-[85vh] overflow-y-auto rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-1.5 font-['Tajawal'] text-xs select-none"
          >
      {/* Section 1: Top quick bar */}
      <div className="grid grid-cols-3 gap-1 pb-1.5 mb-1 border-b border-[var(--cu-border)]">
        <button
          type="button"
          onClick={() =>
            copyText(`${window.location.origin}/calendar?task=${encodeURIComponent(task.id)}`, 'تم نسخ رابط المهمة')
          }
          className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg hover:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] cursor-pointer transition-colors"
        >
          <Link2 className="w-3.5 h-3.5" />
          <span className="text-[10px] font-bold">نسخ الرابط</span>
        </button>
        <button
          type="button"
          onClick={() => copyText(task.id, 'تم نسخ المعرّف')}
          className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg hover:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] cursor-pointer transition-colors"
        >
          <Hash className="w-3.5 h-3.5" />
          <span className="text-[10px] font-bold">نسخ ID</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onOpenTask(task);
            onClose();
          }}
          className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg hover:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] cursor-pointer transition-colors"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span className="text-[10px] font-bold">فتح التفاصيل</span>
        </button>
      </div>

      {/* Section 2: Core */}
      <div className="space-y-0.5 pb-1.5 mb-1 border-b border-[var(--cu-border)]">
        <button
          type="button"
          onClick={() => {
            onPatchTask(task.id, { isFavorite: !task.isFavorite });
            onClose();
          }}
          className="w-full h-7 px-2 rounded-lg flex items-center gap-2 hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer text-start font-semibold"
        >
          <Star
            className={`w-3.5 h-3.5 ${
              task.isFavorite ? 'text-amber-400 fill-amber-400' : 'text-[var(--cu-text-muted)]'
            }`}
          />
          <span>{task.isFavorite ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}</span>
        </button>

        {renaming ? (
          <div className="flex items-center gap-1 px-1 py-0.5">
            <input
              type="text"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename();
                if (e.key === 'Escape') onClose();
              }}
              autoFocus
              className="flex-1 h-7 px-2 rounded-md border border-[var(--cu-accent)] bg-[var(--cu-bg-input)] text-[11px] text-[var(--cu-text-primary)] focus:outline-none"
            />
            <button
              type="button"
              onClick={commitRename}
              className="h-7 px-2 rounded-md bg-[var(--cu-accent)] text-white text-on-accent text-[10px] font-bold cursor-pointer"
            >
              حفظ
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setRenaming(true)}
            className="w-full h-7 px-2 rounded-lg flex items-center gap-2 hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer text-start font-semibold"
          >
            <Pencil className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" />
            <span>إعادة تسمية</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            onPatchTask(task.id, {
              status: isDone ? 'TODO' : 'DONE',
              isCompleted: !isDone,
              completedAt: isDone ? undefined : new Date().toISOString(),
            });
            onClose();
          }}
          className="w-full h-7 px-2 rounded-lg flex items-center gap-2 hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer text-start font-semibold"
        >
          {isDone ? (
            <>
              <RotateCcw className="w-3.5 h-3.5 text-amber-500" />
              <span>إعادة فتح المهمة</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              <span>إتمام المهمة</span>
            </>
          )}
        </button>
      </div>

      {/* Section 3: Organize (Status, Priority, Move to Space, Duplicate, Backlog) */}
      <div className="space-y-2 px-1.5 pb-2 mb-1 border-b border-[var(--cu-border)]">
        {/* 5-status quick chips */}
        <div>
          <div className="text-[10px] font-bold text-[var(--cu-text-muted)] mb-1">الحالة</div>
          <div className="flex flex-wrap gap-1">
            {CAL_STATUS_LIST.map((st) => {
              const active = currentStatus === st.key;
              return (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => {
                    onPatchTask(task.id, {
                      status: st.key as TaskStatus,
                      isCompleted: st.key === 'DONE',
                      completedAt: st.key === 'DONE' ? new Date().toISOString() : undefined,
                    });
                    onClose();
                  }}
                  title={st.labelAr}
                  className={`h-5 px-1.5 rounded text-[9px] font-bold flex items-center gap-1 border cursor-pointer transition-colors ${
                    active
                      ? 'text-[var(--cu-text-primary)]'
                      : 'border-[var(--cu-border)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                  }`}
                  style={
                    active
                      ? { backgroundColor: st.softBg, borderColor: st.color }
                      : undefined
                  }
                >
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: st.color }} />
                  {st.labelAr}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3 priority flags */}
        <div>
          <div className="text-[10px] font-bold text-[var(--cu-text-muted)] mb-1">الأولوية</div>
          <div className="grid grid-cols-3 gap-1">
            {CAL_PRIORITY_LIST.map((pr) => {
              const active = task.priority === pr.key;
              return (
                <button
                  key={pr.key}
                  type="button"
                  onClick={() => {
                    onPatchTask(task.id, { priority: pr.key as TaskPriority });
                    onClose();
                  }}
                  className={`h-6 rounded-md border text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    active
                      ? 'text-[var(--cu-text-primary)]'
                      : 'border-[var(--cu-border)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                  }`}
                  style={
                    active
                      ? { backgroundColor: pr.softBg, borderColor: pr.color }
                      : undefined
                  }
                >
                  <Flag className="w-3 h-3" style={{ color: pr.color }} />
                  {pr.labelAr}
                </button>
              );
            })}
          </div>
        </div>

        {/* Move to space */}
        <div>
          <div className="text-[10px] font-bold text-[var(--cu-text-muted)] mb-1 flex items-center gap-1">
            <FolderInput className="w-3 h-3" />
            نقل إلى مساحة
          </div>
          <div className="grid grid-cols-5 gap-1">
            {SPACE_ORDER.map((spId: LifeSpaceId) => {
              const meta = SPACE_META[spId];
              const Icon = meta.icon;
              const active = task.spaceId === spId;
              return (
                <button
                  key={spId}
                  type="button"
                  title={meta.labelAr}
                  onClick={() => {
                    onPatchTask(task.id, { spaceId: spId });
                    onClose();
                  }}
                  className={`h-7 rounded-md border flex items-center justify-center cursor-pointer transition-colors ${
                    active
                      ? 'border-current'
                      : 'border-[var(--cu-border)] hover:bg-[var(--cu-bg-surface-hover)]'
                  }`}
                  style={
                    active
                      ? { backgroundColor: meta.softBg, color: meta.color, borderColor: meta.color }
                      : { color: meta.color }
                  }
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-0.5 pt-0.5">
          <button
            type="button"
            onClick={() => {
              onDuplicate(task);
              onClose();
            }}
            className="w-full h-7 px-1.5 rounded-lg flex items-center gap-2 hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer text-start font-semibold"
          >
            <Copy className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" />
            <span>تكرار المهمة</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onMoveToBacklog(task);
              onClose();
            }}
            className="w-full h-7 px-1.5 rounded-lg flex items-center gap-2 hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer text-start font-semibold"
          >
            <CalendarOff className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" />
            <span>إعادة للانتظار (إلغاء الجدولة)</span>
          </button>
        </div>
      </div>

      {/* Section 4: Type + Focus Timer shortcut */}
      <div className="px-1.5 pb-1.5 mb-1 border-b border-[var(--cu-border)] space-y-1.5">
        {onToggleFocus && (currentType === 'focus_time' || task.spaceId === 'work') && (
          <button
            type="button"
            onClick={() => {
              onToggleFocus(task);
              onClose();
            }}
            className="w-full h-7 px-2 rounded-lg flex items-center gap-2 bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] hover:opacity-90 cursor-pointer text-start font-extrabold"
          >
            {focusedTaskId === task.id ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                <span>إيقاف جلسة التركيز</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>بدء جلسة التركيز الآن</span>
              </>
            )}
          </button>
        )}
        <div className="text-[10px] font-bold text-[var(--cu-text-muted)]">نوع العنصر</div>
        <div className="grid grid-cols-2 gap-1">
          {CAL_ITEM_TYPE_LIST.map((it) => {
            const Icon = it.icon;
            const active = currentType === it.key;
            return (
              <button
                key={it.key}
                type="button"
                onClick={() => {
                  onPatchTask(task.id, { calendarItemType: it.key as CalendarItemType });
                  onClose();
                }}
                className={`h-6 px-1.5 rounded-md border text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                  active
                    ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                    : 'border-[var(--cu-border)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                }`}
              >
                <Icon className="w-3 h-3" />
                {it.labelAr}
              </button>
            );
          })}
        </div>
      </div>

      {/* Section 5: Danger */}
      <div className="space-y-0.5">
        <button
          type="button"
          onClick={() => {
            onPatchTask(task.id, { isArchived: !task.isArchived });
            onClose();
          }}
          className="w-full h-7 px-2 rounded-lg flex items-center gap-2 hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer text-start font-semibold"
        >
          <Archive className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" />
          <span>{task.isArchived ? 'إلغاء الأرشفة' : 'أرشفة'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onDelete(task);
            onClose();
          }}
          className="w-full h-7 px-2 rounded-lg flex items-center gap-2 text-rose-500 hover:bg-rose-500/12 cursor-pointer text-start font-bold"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>حذف نهائياً</span>
        </button>
      </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>,
    document.body
  );
};
