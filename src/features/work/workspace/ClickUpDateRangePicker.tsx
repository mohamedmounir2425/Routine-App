import React, { useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { useWorkPopoverDismiss } from './useWorkPopoverDismiss';

interface ClickUpDateRangePickerProps {
  startDate?: string;
  dueDate?: string;
  onChange: (next: { startDate?: string; dueDate?: string }) => void;
  disabled?: boolean;
  compact?: boolean;
  dueState?: 'overdue' | 'today' | 'upcoming' | 'none';
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  align?: 'start' | 'center' | 'end';
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIsoDate(iso?: string): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function addDays(base: Date, days: number): Date {
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

function formatShortMD(iso?: string): string {
  const d = parseIsoDate(iso);
  if (!d) return '';
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function formatShortMDY(iso?: string): string {
  const d = parseIsoDate(iso);
  if (!d) return '';
  return `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(-2)}`;
}

function formatDayShort(d: Date): string {
  return d.toLocaleDateString('en-US', { weekday: 'short' });
}

function formatDayMonth(d: Date): string {
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
}

function buildCalendarGrid(year: number, month: number): Array<{ date: Date; iso: string; inMonth: boolean }> {
  const first = new Date(year, month, 1);
  const startOffset = first.getDay();
  const start = addDays(first, -startOffset);
  const cells: Array<{ date: Date; iso: string; inMonth: boolean }> = [];
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i);
    cells.push({
      date: d,
      iso: toIsoDate(d),
      inMonth: d.getMonth() === month,
    });
  }
  return cells;
}

export const ClickUpDateRangePicker: React.FC<ClickUpDateRangePickerProps> = ({
  startDate,
  dueDate,
  onChange,
  disabled = false,
  compact = false,
  dueState = 'none',
  placeholder = 'Empty',
  ariaLabel = 'Dates',
  className = '',
  align = 'start',
}) => {
  const [open, setOpen] = useState(false);
  const [activeField, setActiveField] = useState<'start' | 'due'>('due');
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const today = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);
  const todayIso = toIsoDate(today);

  const [viewYear, setViewYear] = useState(() => (parseIsoDate(dueDate || startDate) || today).getFullYear());
  const [viewMonth, setViewMonth] = useState(() => (parseIsoDate(dueDate || startDate) || today).getMonth());

  const handleOpenChange = (next: boolean) => {
    if (disabled) return;
    setOpen(next);
    if (next) {
      const anchor = parseIsoDate(dueDate || startDate) || today;
      setViewYear(anchor.getFullYear());
      setViewMonth(anchor.getMonth());
      setActiveField(startDate && !dueDate ? 'due' : dueDate ? 'start' : 'due');
    }
  };

  useWorkPopoverDismiss(open, () => handleOpenChange(false), [triggerRef, contentRef]);

  const applyDate = (iso: string) => {
    if (activeField === 'start') {
      if (dueDate && iso > dueDate) {
        onChange({ startDate: iso, dueDate: iso });
      } else {
        onChange({ startDate: iso, dueDate });
      }
      setActiveField('due');
    } else {
      if (startDate && iso < startDate) {
        onChange({ startDate: iso, dueDate: startDate });
      } else {
        onChange({ startDate, dueDate: iso });
      }
    }
  };

  const shortcuts = useMemo(() => {
    const dayOfWeek = today.getDay(); // 0 Sun .. 6 Sat
    const daysToSat = (6 - dayOfWeek + 7) % 7 || 7;
    const daysToNextMon = ((1 - dayOfWeek + 7) % 7) || 7;
    const thisWeekend = addDays(today, dayOfWeek === 6 ? 0 : daysToSat);
    const nextWeek = addDays(today, daysToNextMon);
    const nextWeekend = addDays(thisWeekend, 7);
    const twoWeeks = addDays(today, 14);
    const fourWeeks = addDays(today, 28);

    return [
      { key: 'today', label: 'Today', meta: formatDayShort(today), iso: todayIso },
      { key: 'later', label: 'Later', meta: 'Today', iso: todayIso },
      {
        key: 'tomorrow',
        label: 'Tomorrow',
        meta: formatDayShort(addDays(today, 1)),
        iso: toIsoDate(addDays(today, 1)),
      },
      {
        key: 'this_weekend',
        label: 'This weekend',
        meta: formatDayShort(thisWeekend),
        iso: toIsoDate(thisWeekend),
      },
      {
        key: 'next_week',
        label: 'Next week',
        meta: formatDayShort(nextWeek),
        iso: toIsoDate(nextWeek),
      },
      {
        key: 'next_weekend',
        label: 'Next weekend',
        meta: formatDayMonth(nextWeekend),
        iso: toIsoDate(nextWeekend),
      },
      {
        key: '2_weeks',
        label: '2 weeks',
        meta: formatDayMonth(twoWeeks),
        iso: toIsoDate(twoWeeks),
      },
      {
        key: '4_weeks',
        label: '4 weeks',
        meta: formatDayMonth(fourWeeks),
        iso: toIsoDate(fourWeeks),
      },
    ];
  }, [today, todayIso]);

  const calendarCells = useMemo(
    () => buildCalendarGrid(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const hasAnyDate = Boolean(startDate || dueDate);
  const labelText =
    startDate && dueDate
      ? startDate === dueDate
        ? `${formatShortMD(startDate)} → ${formatShortMD(dueDate)}`
        : `${formatShortMD(startDate)} → ${formatShortMD(dueDate)}`
      : dueDate
      ? formatShortMD(dueDate)
      : startDate
      ? `${formatShortMD(startDate)} →`
      : placeholder;

  const toneClass =
    dueState === 'overdue'
      ? 'text-red-500'
      : dueState === 'today'
      ? 'text-amber-600 dark:text-amber-400'
      : hasAnyDate
      ? 'text-[var(--cu-text-primary)]'
      : 'text-[var(--cu-text-muted)]';

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <div
          ref={triggerRef}
          role="button"
          tabIndex={disabled ? -1 : 0}
          dir="ltr"
          aria-label={ariaLabel}
          onKeyDown={(e) => {
            if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              handleOpenChange(!open);
            }
          }}
          className={`group/date inline-flex items-center justify-between gap-1.5 rounded-md border border-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.06] data-[state=open]:bg-black/[0.05] dark:data-[state=open]:bg-white/[0.08] transition-colors cursor-pointer select-none ${
            compact ? 'h-6 px-1.5 text-[11px]' : 'h-[30px] px-2 text-[13px] w-full max-w-[260px]'
          } ${disabled ? 'pointer-events-none opacity-75' : ''} ${toneClass} ${className}`}
        >
          <span className="inline-flex items-center gap-1.5 min-w-0 font-medium tabular-nums">
            <Calendar
              className={`${compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} shrink-0 opacity-80`}
              strokeWidth={1.75}
            />
            {(!compact || hasAnyDate) && <span className="truncate">{labelText}</span>}
          </span>
          {!disabled && hasAnyDate && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange({ startDate: undefined, dueDate: undefined });
              }}
              className="opacity-0 group-hover/date:opacity-100 w-4 h-4 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer shrink-0 transition-opacity"
              aria-label="Clear dates"
            >
              <X className="w-3 h-3" strokeWidth={1.75} />
            </button>
          )}
        </div>
      </PopoverTrigger>

      <PopoverContent
        ref={contentRef}
        data-work-popover="true"
        dir="ltr"
        align={align}
        className="w-[496px] max-w-[calc(100vw-24px)] p-3 rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-xl text-[var(--cu-text-primary)]"
      >
        {/* Top Start | Due Input Row */}
        <div className="grid grid-cols-2 gap-2 pb-3 border-b border-[var(--cu-border)]">
          <div
            onClick={() => setActiveField('start')}
            className={`h-9 px-2.5 rounded-md border flex items-center justify-between gap-1.5 cursor-pointer transition-colors ${
              activeField === 'start'
                ? 'border-[#7b68ee] ring-2 ring-[#7b68ee]/15 bg-[var(--cu-bg-input)]'
                : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:border-[var(--cu-border-strong)]'
            }`}
          >
            <span className="flex items-center gap-1.5 min-w-0 text-[12.5px]">
              <Calendar
                className={`w-3.5 h-3.5 shrink-0 ${
                  activeField === 'start' ? 'text-[#7b68ee]' : 'text-[var(--cu-text-muted)]'
                }`}
                strokeWidth={1.75}
              />
              <span
                className={`truncate tabular-nums ${
                  startDate ? 'font-semibold' : 'text-[var(--cu-text-muted)]'
                }`}
              >
                {startDate ? formatShortMDY(startDate) : 'Start date'}
              </span>
            </span>
            {startDate && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange({ startDate: undefined, dueDate });
                }}
                className="w-4 h-4 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-pointer shrink-0"
                aria-label="Clear start date"
              >
                <X className="w-3 h-3" strokeWidth={1.75} />
              </button>
            )}
          </div>

          <div
            onClick={() => setActiveField('due')}
            className={`h-9 px-2.5 rounded-md border flex items-center justify-between gap-1.5 cursor-pointer transition-colors ${
              activeField === 'due'
                ? 'border-[#7b68ee] ring-2 ring-[#7b68ee]/15 bg-[var(--cu-bg-input)]'
                : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:border-[var(--cu-border-strong)]'
            }`}
          >
            <span className="flex items-center gap-1.5 min-w-0 text-[12.5px]">
              <Calendar
                className={`w-3.5 h-3.5 shrink-0 ${
                  activeField === 'due' ? 'text-[#7b68ee]' : 'text-[var(--cu-text-muted)]'
                }`}
                strokeWidth={1.75}
              />
              <span
                className={`truncate tabular-nums ${
                  dueDate ? 'font-semibold' : 'text-[var(--cu-text-muted)]'
                }`}
              >
                {dueDate ? formatShortMDY(dueDate) : 'Due date'}
              </span>
            </span>
            {dueDate && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange({ startDate, dueDate: undefined });
                }}
                className="w-4 h-4 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-pointer shrink-0"
                aria-label="Clear due date"
              >
                <X className="w-3 h-3" strokeWidth={1.75} />
              </button>
            )}
          </div>
        </div>

        {/* Two-column body: Shortcuts (left) | Monthly Calendar (right) */}
        <div className="pt-3 grid grid-cols-1 sm:grid-cols-[176px_1fr] gap-3">
          {/* Shortcuts */}
          <div className="sm:border-e sm:border-[var(--cu-border)] sm:pe-2.5 space-y-0.5">
            {shortcuts.map((sc) => (
              <button
                key={sc.key}
                type="button"
                onClick={() => {
                  applyDate(sc.iso);
                  const d = parseIsoDate(sc.iso);
                  if (d) {
                    setViewYear(d.getFullYear());
                    setViewMonth(d.getMonth());
                  }
                }}
                className="w-full h-8 px-2 rounded-md flex items-center justify-between gap-2 text-[12.5px] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer transition-colors"
              >
                <span className="font-medium text-[var(--cu-text-primary)] truncate">
                  {sc.label}
                </span>
                <span className="text-[11px] text-[var(--cu-text-muted)] shrink-0 tabular-nums">
                  {sc.meta}
                </span>
              </button>
            ))}
          </div>

          {/* Calendar Grid */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="text-[13px] font-bold">
                {MONTHS[viewMonth]} {viewYear}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setViewYear(today.getFullYear());
                    setViewMonth(today.getMonth());
                  }}
                  className="h-6 px-2 rounded-md text-[11px] font-semibold text-[var(--cu-text-secondary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={goPrevMonth}
                  className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={goNextMonth}
                  className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                  aria-label="Next month"
                >
                  <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 text-center">
              {WEEKDAYS.map((day) => (
                <div
                  key={day}
                  className="h-6 flex items-center justify-center text-[10.5px] font-semibold text-[var(--cu-text-muted)]"
                >
                  {day}
                </div>
              ))}
              {calendarCells.map((cell) => {
                const isStart = Boolean(startDate && cell.iso === startDate);
                const isDue = Boolean(dueDate && cell.iso === dueDate);
                const isSelected = isStart || isDue;
                const isInRange = Boolean(
                  startDate && dueDate && cell.iso > startDate && cell.iso < dueDate
                );
                const isToday = cell.iso === todayIso;

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => applyDate(cell.iso)}
                    className={`h-8 text-[12px] tabular-nums flex items-center justify-center cursor-pointer transition-colors relative ${
                      isInRange ? 'bg-[#7b68ee]/15 text-[var(--cu-text-primary)]' : 'rounded-md'
                    } ${
                      isSelected
                        ? 'bg-[#7b68ee] text-white font-bold rounded-md z-10'
                        : isToday
                        ? 'bg-rose-500 text-white font-bold rounded-md'
                        : cell.inMonth
                        ? 'text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                        : 'text-[var(--cu-text-muted)]/50 hover:bg-black/[0.04]'
                    }`}
                  >
                    {cell.date.getDate()}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
};
