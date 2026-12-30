import React from 'react';
import { Layers, X } from 'lucide-react';
import { cn } from '../../../lib/utils';

export interface WorkDockWindowItem {
  taskId: string;
  title: string;
  statusColor: string;
  minimized: boolean;
  isActive: boolean;
}

interface WorkWindowDockProps {
  dir?: 'ltr' | 'rtl';
  windows: WorkDockWindowItem[];
  onFocusWindow: (taskId: string) => void;
  onCloseWindow: (taskId: string) => void;
  onCloseAll: () => void;
}

export const WorkWindowDock: React.FC<WorkWindowDockProps> = ({
  dir = 'ltr',
  windows,
  onFocusWindow,
  onCloseWindow,
  onCloseAll,
}) => {
  const isRtl = dir === 'rtl';
  const shouldShow = windows.length > 1 || windows.some((w) => w.minimized);
  if (!shouldShow) return null;

  return (
    <div
      dir={dir}
      className="hidden md:flex fixed bottom-3 end-3 z-[99] items-center gap-1 p-1 rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)]/95 backdrop-blur-md shadow-xl max-w-[min(92vw,720px)]"
      aria-label={isRtl ? 'نوافذ المهام المفتوحة' : 'Open task windows'}
    >
      <span className="w-7 h-7 rounded-lg bg-[var(--cu-bg-surface)] border border-[var(--cu-border)] flex items-center justify-center text-[var(--cu-text-muted)] shrink-0">
        <Layers className="w-3.5 h-3.5" />
      </span>

      <div className="flex items-center gap-1 overflow-x-auto max-w-[540px] py-0.5">
        {windows.map((win) => (
          <div
            key={win.taskId}
            className={cn(
              'group h-7 ps-2 pe-1 rounded-lg border flex items-center gap-1.5 text-[11.5px] font-medium max-w-[170px] shrink-0 transition-colors cursor-pointer',
              win.isActive && !win.minimized
                ? 'border-[var(--cu-accent)]/60 bg-[var(--cu-accent-soft)] text-[var(--cu-text-primary)]'
                : win.minimized
                ? 'border-dashed border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)]/70 text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)]'
                : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)]'
            )}
            onClick={() => onFocusWindow(win.taskId)}
            title={win.title}
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: win.statusColor }}
            />
            <span dir="auto" className="truncate flex-1 min-w-0">
              {win.title}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCloseWindow(win.taskId);
              }}
              aria-label={isRtl ? 'إغلاق النافذة' : 'Close window'}
              className="w-4 h-4 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-rose-500 hover:bg-rose-500/10 opacity-70 group-hover:opacity-100 cursor-pointer shrink-0"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>

      {windows.length > 1 && (
        <button
          type="button"
          onClick={onCloseAll}
          className="h-7 px-2 rounded-lg text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer transition-colors shrink-0"
          title={isRtl ? 'إغلاق كل النوافذ (Alt+Shift+W)' : 'Close all windows (Alt+Shift+W)'}
        >
          {isRtl ? 'إغلاق الكل' : 'Close all'}
        </button>
      )}
    </div>
  );
};
