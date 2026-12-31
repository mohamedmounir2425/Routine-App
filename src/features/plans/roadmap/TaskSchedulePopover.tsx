import React, { useEffect, useState } from 'react';
import { Calendar, Clock, X } from 'lucide-react';
import { toast } from 'sonner';
import { saveTask } from '../../../db/taskQueries';
import type { LifeTask } from '../../../types';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { DatePicker } from '../../../components/ui/date-picker';
import { addDaysToLocalDate } from '../../../utils/dateUtils';
import { cn } from '../../../lib/utils';

export interface TaskSchedulePopoverProps {
  task: LifeTask;
  todayStr: string;
  disabled?: boolean;
  onSaved?: () => void;
}

function formatDueChip(dueDate: string | undefined, scheduledTime: string | undefined, todayStr: string): string {
  if (!dueDate) return 'جدولة';
  const tomorrowStr = addDaysToLocalDate(todayStr, 1);
  const dateLabel =
    dueDate === todayStr ? 'اليوم' : dueDate === tomorrowStr ? 'غداً' : dueDate;
  return scheduledTime ? `${dateLabel} · ${scheduledTime}` : dateLabel;
}

export const TaskSchedulePopover: React.FC<TaskSchedulePopoverProps> = ({
  task,
  todayStr,
  disabled = false,
  onSaved,
}) => {
  const [open, setOpen] = useState(false);
  const [draftDate, setDraftDate] = useState(task.dueDate || '');
  const [draftTime, setDraftTime] = useState(task.scheduledTime || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraftDate(task.dueDate || '');
    setDraftTime(task.scheduledTime || '');
  }, [open, task.dueDate, task.scheduledTime]);

  const tomorrowStr = addDaysToLocalDate(todayStr, 1);
  const in3DaysStr = addDaysToLocalDate(todayStr, 3);
  const nextWeekStr = addDaysToLocalDate(todayStr, 7);

  const presets = [
    { label: 'اليوم', value: todayStr },
    { label: 'غداً', value: tomorrowStr },
    { label: 'بعد 3 أيام', value: in3DaysStr },
    { label: 'الأسبوع القادم', value: nextWeekStr },
  ];

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveTask({
        ...task,
        dueDate: draftDate || undefined,
        scheduledTime: draftTime || undefined,
        updatedAt: new Date().toISOString(),
      });
      setOpen(false);
      toast.success(draftDate ? 'تمت جدولة المهمة في التقويم' : 'تم تحديث موعد المهمة');
      onSaved?.();
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setSaving(true);
    try {
      await saveTask({
        ...task,
        dueDate: undefined,
        scheduledTime: undefined,
        updatedAt: new Date().toISOString(),
      });
      setDraftDate('');
      setDraftTime('');
      setOpen(false);
      toast('تم مسح جدولة المهمة');
      onSaved?.();
    } finally {
      setSaving(false);
    }
  };

  const hasDate = Boolean(task.dueDate);
  const isOverdue = hasDate && !task.isCompleted && (task.dueDate as string) < todayStr;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          onClick={(e) => e.stopPropagation()}
          title="جدولة المهمة في التقويم"
          className={cn(
            'min-h-8 px-2 rounded-lg border text-[10.5px] font-bold inline-flex items-center gap-1 shrink-0 transition-colors',
            disabled ? 'cursor-default opacity-70' : 'cursor-pointer',
            isOverdue
              ? 'border-warning-border bg-warning-soft text-warning-text'
              : hasDate
                ? 'border-[var(--pl-accent-border)] bg-[var(--pl-accent-soft)] text-[var(--pl-accent)]'
                : 'border-[var(--pl-border)] bg-[var(--pl-bg-subtle)] text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)]'
          )}
        >
          <Calendar className="size-3 shrink-0" />
          <span className={cn(hasDate && 'font-mono tabular-nums')}>
            {formatDueChip(task.dueDate, task.scheduledTime, todayStr)}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-72 p-3 space-y-3 font-['Tajawal']"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-black text-text-primary">جدولة المهمة</span>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="إغلاق"
            className="grid size-6 place-items-center rounded-md text-text-muted hover:text-text-primary hover:bg-bg-subtle cursor-pointer"
          >
            <X className="size-3.5" />
          </button>
        </div>

        {/* Quick 1-Tap Presets */}
        <div className="grid grid-cols-2 gap-1.5">
          {presets.map((p) => {
            const active = draftDate === p.value;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => setDraftDate(p.value)}
                className={cn(
                  'min-h-8.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors',
                  active
                    ? 'border-space-border bg-space-soft text-space-text'
                    : 'border-border-default bg-bg-subtle text-text-secondary hover:text-text-primary'
                )}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {/* Custom Date Picker */}
        <div className="space-y-1">
          <label className="block text-[11px] font-bold text-text-secondary">تاريخ مخصص</label>
          <DatePicker
            value={draftDate || null}
            onChange={(iso) => setDraftDate(iso || '')}
            presetContext="schedule"
            placeholder="اختر تاريخاً…"
          />
        </div>

        {/* Optional Time Input */}
        <div className="space-y-1">
          <label className="flex items-center gap-1 text-[11px] font-bold text-text-secondary">
            <Clock className="size-3" />
            <span>وقت اختياري</span>
          </label>
          <div className="flex items-center gap-1.5">
            <input
              type="time"
              value={draftTime}
              onChange={(e) => setDraftTime(e.target.value)}
              className="flex-1 min-h-9 px-2.5 rounded-lg bg-bg-subtle border border-border-default text-xs font-mono text-text-primary focus:outline-none focus:border-space-primary"
            />
            {draftTime && (
              <button
                type="button"
                onClick={() => setDraftTime('')}
                aria-label="مسح الوقت"
                className="grid size-9 place-items-center rounded-lg border border-border-default bg-bg-subtle text-text-muted hover:text-text-primary cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-border-subtle">
          <button
            type="button"
            disabled={saving || (!task.dueDate && !task.scheduledTime && !draftDate && !draftTime)}
            onClick={() => void handleClear()}
            className="min-h-9 px-2.5 rounded-lg text-[11px] font-bold text-text-muted hover:text-danger-text hover:bg-danger-soft disabled:opacity-40 cursor-pointer"
          >
            مسح الجدولة
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="min-h-9 px-4 rounded-lg bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black cursor-pointer disabled:opacity-60"
          >
            حفظ
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
};
