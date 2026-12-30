import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Hourglass, X } from 'lucide-react';
import { ClickUpDateRangePicker } from './ClickUpDateRangePicker';
import { Input } from '../../../components/ui/input';
import type { LifeTask, TaskWaitingContext } from '../../../types';

interface WaitingContextPopoverProps {
  dir?: 'ltr' | 'rtl';
  isOpen: boolean;
  task: LifeTask | null;
  onSave: (taskId: string, context: TaskWaitingContext) => Promise<void>;
  onSkip: () => void;
}

export const WaitingContextPopover: React.FC<WaitingContextPopoverProps> = ({
  dir = 'ltr',
  isOpen,
  task,
  onSave,
  onSkip,
}) => {
  const [waitingOn, setWaitingOn] = useState('');
  const [waitingReason, setWaitingReason] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen || !task) return;
    setWaitingOn(task.waitingContext?.waitingOn || '');
    setWaitingReason(task.waitingContext?.waitingReason || '');
    setFollowUpDate(task.waitingContext?.followUpDate || '');
  }, [isOpen, task]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (document.querySelector('[data-work-popover="true"], [role="dialog"]')) return;
      onSkip();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onSkip]);

  if (!isOpen || !task || typeof document === 'undefined') return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(task.id, {
        waitingOn: waitingOn.trim() || undefined,
        waitingReason: waitingReason.trim() || undefined,
        followUpDate: followUpDate || undefined,
        blockedSince: task.waitingContext?.blockedSince || new Date().toISOString(),
      });
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      dir={dir}
      className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      onClick={onSkip}
    >
      <div
        className="w-full max-w-sm rounded-xl border border-[var(--cu-status-waiting)]/40 bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 h-10 flex items-center justify-between border-b border-[var(--cu-border)] bg-[var(--cu-status-waiting-soft)]">
          <div className="flex items-center gap-2 min-w-0">
            <Hourglass className="w-3.5 h-3.5 text-[var(--cu-status-waiting)] shrink-0" />
            <span className="text-xs font-bold truncate">سبب الانتظار</span>
          </div>
          <button
            type="button"
            onClick={onSkip}
            className="w-6 h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3">
          <p dir="auto" className="text-[11px] font-bold text-[var(--cu-text-secondary)] truncate">
            {task.title}
          </p>

          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-[var(--cu-text-muted)]">
              مستني مين؟ (شخص / فريق / عميل)
            </label>
            <Input
              dir="auto"
              autoFocus
              value={waitingOn}
              onChange={(e) => setWaitingOn(e.target.value)}
              placeholder="مثال: م. أحمد (Backend API)"
              className="h-8 px-2.5 py-0 rounded-md border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)]"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-[var(--cu-text-muted)]">
              السبب / التفاصيل
            </label>
            <Input
              dir="auto"
              value={waitingReason}
              onChange={(e) => setWaitingReason(e.target.value)}
              placeholder="مثال: بانتظار رفع الـ endpoint على Staging"
              className="h-8 px-2.5 py-0 rounded-md border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)]"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-[var(--cu-text-muted)]">
              تاريخ المتابعة (اختياري)
            </label>
            <ClickUpDateRangePicker
              singleDate
              dir={dir}
              dueDate={followUpDate || undefined}
              onChange={({ dueDate }) => setFollowUpDate(dueDate ?? '')}
              placeholder="بدون تاريخ متابعة"
              ariaLabel="تاريخ المتابعة"
              className="rounded-md border-[var(--cu-border)] bg-[var(--cu-bg-input)] max-w-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--cu-border)]">
            <button
              type="button"
              onClick={onSkip}
              className="h-7 px-3 rounded-md border border-[var(--cu-border)] text-[11px] font-semibold text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
            >
              تخطي
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-7 px-3.5 rounded-md bg-[var(--cu-status-waiting)] hover:opacity-90 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
            >
              حفظ
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
