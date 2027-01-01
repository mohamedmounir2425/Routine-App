import React, { useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { cn } from '../../../lib/utils';
import { useWorkPopoverDismiss } from './useWorkPopoverDismiss';

interface ClickUpDateRangePickerProps {
  startDate?: string;
  dueDate?: string;
  singleDate?: boolean;
  onChange: (next: { startDate?: string; dueDate?: string }) => void;
  disabled?: boolean;
  compact?: boolean;
  dueState?: 'overdue' | 'today' | 'upcoming' | 'none';
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  align?: 'start' | 'center' | 'end';
  displayLabel?: string;
  dir?: 'ltr' | 'rtl';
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

export const ClickUpDateRangePicker: React.FC<ClickUpDateRangePickerProps> = (props) => {
  const {
    startDate,
    dueDate,
    singleDate = false,
    onChange,
    disabled = false,
    compact = false,
    dueState = 'none',
    placeholder = 'Empty',
    ariaLabel = 'Dates',
    className = '',
    displayLabel,
    dir = 'ltr',
  } = props;
  const [open, setOpen] = useState(false);

  if (open) {
    return <ClickUpDateRangePickerOpen {...props} onClose={() => setOpen(false)} />;
  }

  const hasAnyDate = Boolean(displayLabel || (!singleDate && startDate) || dueDate);
  const labelText =
    displayLabel !== undefined
      ? displayLabel || placeholder
      : singleDate
      ? dueDate
        ? formatShortMD(dueDate)
        : placeholder
      : startDate && dueDate
      ? `${formatShortMD(startDate)} → ${formatShortMD(dueDate)}`
      : dueDate
      ? formatShortMD(dueDate)
      : startDate
      ? `${formatShortMD(startDate)} →`
      : placeholder;

  const toneClass =
    dueState === 'overdue'
      ? 'text-danger-text font-semibold'
      : dueState === 'today'
      ? 'text-warning-text font-semibold'
      : hasAnyDate
      ? 'text-[var(--cu-text-primary)]'
      : 'text-[var(--cu-text-muted)]';

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      dir={dir}
      aria-label={ariaLabel}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) setOpen(true);
      }}
      onKeyDown={(e) => {
        if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }
      }}
      className={cn(
        'group/date inline-flex items-center justify-between gap-1.5 rounded-md border border-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer select-none',
        compact
          ? 'min-h-11 md:min-h-0 md:h-[26px] px-1.5 text-[11px]'
          : 'min-h-11 md:min-h-[30px] md:h-[30px] px-2 text-[13px] w-full max-w-[260px]',
        disabled && 'pointer-events-none opacity-75',
        toneClass,
        className
      )}
    >
      <span className="inline-flex items-center gap-1 min-w-0 font-medium tabular-nums">
        <Calendar
          className={cn(compact ? 'w-3 h-3' : 'w-3.5 h-3.5', 'shrink-0 opacity-80')}
          strokeWidth={1.75}
        />
        {(!compact || hasAnyDate) && <span className="truncate">{labelText}</span>}
      </span>
      {!disabled && hasAnyDate && !compact && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onChange(singleDate ? { dueDate: undefined } : { startDate: undefined, dueDate: undefined });
          }}
          className="opacity-100 md:opacity-0 md:group-hover/date:opacity-100 min-w-6 min-h-6 md:min-w-4 md:min-h-4 md:w-4 md:h-4 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer shrink-0 transition-opacity"
          aria-label="Clear dates"
        >
          <X className="w-3 h-3" strokeWidth={1.75} />
        </button>
      )}
    </div>
  );
};

const ClickUpDateRangePickerOpen: React.FC<
  ClickUpDateRangePickerProps & { onClose: () => void }
> = ({
  startDate,
  dueDate,
  singleDate = false,
  onChange,
  disabled = false,
  compact = false,
  dueState = 'none',
  placeholder = 'Empty',
  ariaLabel = 'Dates',
  className = '',
  align = 'start',
  displayLabel,
  dir = 'ltr',
  onClose,
}) => {
  const isMobile = useIsMobile();
  const [activeField, setActiveField] = useState<'start' | 'due'>(() =>
    singleDate ? 'due' : startDate && !dueDate ? 'due' : dueDate ? 'start' : 'due'
  );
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
    if (!next) onClose();
  };

  useWorkPopoverDismiss(!isMobile, onClose, [triggerRef, contentRef]);

  const applyDate = (iso: string) => {
    if (singleDate) {
      onChange({ dueDate: iso });
      onClose();
      return;
    }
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

  const hasAnyDate = Boolean(displayLabel || (!singleDate && startDate) || dueDate);
  const labelText =
    displayLabel !== undefined
      ? displayLabel || placeholder
      : singleDate
      ? dueDate
        ? formatShortMD(dueDate)
        : placeholder
      : startDate && dueDate
      ? `${formatShortMD(startDate)} → ${formatShortMD(dueDate)}`
      : dueDate
      ? formatShortMD(dueDate)
      : startDate
      ? `${formatShortMD(startDate)} →`
      : placeholder;

  const toneClass =
    dueState === 'overdue'
      ? 'text-danger-text font-semibold'
      : dueState === 'today'
      ? 'text-warning-text font-semibold'
      : hasAnyDate
      ? 'text-[var(--cu-text-primary)]'
      : 'text-[var(--cu-text-muted)]';

  const triggerEl = (
    <div
      ref={triggerRef}
      role="button"
      tabIndex={disabled ? -1 : 0}
      dir={dir}
      aria-label={ariaLabel}
      onClick={(e) => {
        e.stopPropagation();
        if (isMobile) handleOpenChange(false);
      }}
      onKeyDown={(e) => {
        if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          handleOpenChange(false);
        }
      }}
      className={cn(
        'group/date inline-flex items-center justify-between gap-1.5 rounded-md border border-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.06] data-[state=open]:bg-black/[0.05] dark:data-[state=open]:bg-white/[0.08] transition-colors cursor-pointer select-none',
        compact
          ? 'min-h-11 md:min-h-0 md:h-[26px] px-1.5 text-[11px]'
          : 'min-h-11 md:min-h-[30px] md:h-[30px] px-2 text-[13px] w-full max-w-[260px]',
        disabled && 'pointer-events-none opacity-75',
        toneClass,
        className
      )}
    >
      <span className="inline-flex items-center gap-1 min-w-0 font-medium tabular-nums">
        <Calendar
          className={cn(compact ? 'w-3 h-3' : 'w-3.5 h-3.5', 'shrink-0 opacity-80')}
          strokeWidth={1.75}
        />
        {(!compact || hasAnyDate) && <span className="truncate">{labelText}</span>}
      </span>
      {!disabled && hasAnyDate && !compact && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onChange(singleDate ? { dueDate: undefined } : { startDate: undefined, dueDate: undefined });
          }}
          className="opacity-100 md:opacity-0 md:group-hover/date:opacity-100 min-w-6 min-h-6 md:min-w-4 md:min-h-4 md:w-4 md:h-4 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer shrink-0 transition-opacity"
          aria-label="Clear dates"
        >
          <X className="w-3 h-3" strokeWidth={1.75} />
        </button>
      )}
    </div>
  );

  const pickerBody = (
    <div dir={dir} className="space-y-3">
      {/* Top Start | Due Input Row (single box when singleDate) */}
      <div className={cn('grid gap-2 pb-3 border-b border-[var(--cu-border)]', singleDate ? 'grid-cols-1' : 'grid-cols-2')}>
        {!singleDate && (
        <div
          onClick={() => setActiveField('start')}
          className={`min-h-11 md:min-h-9 md:h-9 px-2.5 rounded-md border flex items-center justify-between gap-1.5 cursor-pointer transition-colors ${
            activeField === 'start'
              ? 'border-[var(--cu-accent)] ring-2 ring-[var(--cu-accent)]/20 bg-[var(--cu-bg-input)]'
              : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:border-[var(--cu-border-strong)]'
          }`}
        >
          <span className="flex items-center gap-1.5 min-w-0 text-[12.5px]">
            <Calendar
              className={`w-3.5 h-3.5 shrink-0 ${
                activeField === 'start' ? 'text-[var(--cu-accent)]' : 'text-[var(--cu-text-muted)]'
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
              className="min-w-7 min-h-7 md:min-w-4 md:min-h-4 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-pointer shrink-0"
              aria-label="Clear start date"
            >
              <X className="w-3 h-3" strokeWidth={1.75} />
            </button>
          )}
        </div>
        )}

        <div
          onClick={() => setActiveField('due')}
          className={`min-h-11 md:min-h-9 md:h-9 px-2.5 rounded-md border flex items-center justify-between gap-1.5 cursor-pointer transition-colors ${
            activeField === 'due'
              ? 'border-[var(--cu-accent)] ring-2 ring-[var(--cu-accent)]/20 bg-[var(--cu-bg-input)]'
              : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:border-[var(--cu-border-strong)]'
          }`}
        >
          <span className="flex items-center gap-1.5 min-w-0 text-[12.5px]">
            <Calendar
              className={`w-3.5 h-3.5 shrink-0 ${
                activeField === 'due' ? 'text-[var(--cu-accent)]' : 'text-[var(--cu-text-muted)]'
              }`}
              strokeWidth={1.75}
            />
            <span
              className={`truncate tabular-nums ${
                dueDate ? 'font-semibold' : 'text-[var(--cu-text-muted)]'
              }`}
            >
              {dueDate ? formatShortMDY(dueDate) : singleDate ? ariaLabel : 'Due date'}
            </span>
          </span>
          {dueDate && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange(singleDate ? { dueDate: undefined } : { startDate, dueDate: undefined });
              }}
              className="min-w-7 min-h-7 md:min-w-4 md:min-h-4 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-pointer shrink-0"
              aria-label="Clear date"
            >
              <X className="w-3 h-3" strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>

      {/* Two-column body: Shortcuts (start) | Monthly Calendar (end); stacked on mobile */}
      <div className="grid grid-cols-1 md:grid-cols-[176px_1fr] gap-3">
        {/* Shortcuts */}
        <div className="md:border-e md:border-[var(--cu-border)] md:pe-2.5 grid grid-cols-2 md:grid-cols-1 gap-0.5">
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
              className="w-full min-h-11 md:min-h-8 md:h-8 px-2 rounded-md flex items-center justify-between gap-2 text-[12.5px] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer transition-colors"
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
                className="min-h-9 md:min-h-6 md:h-6 px-2.5 md:px-2 rounded-md text-[11px] font-semibold text-[var(--cu-text-secondary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
              >
                Today
              </button>
              <button
                type="button"
                onClick={goPrevMonth}
                className="min-w-9 min-h-9 md:min-w-6 md:min-h-6 md:w-6 md:h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={goNextMonth}
                className="min-w-9 min-h-9 md:min-w-6 md:min-h-6 md:w-6 md:h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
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
              const isStart = Boolean(!singleDate && startDate && cell.iso === startDate);
              const isDue = Boolean(dueDate && cell.iso === dueDate);
              const hasRange = Boolean(!singleDate && startDate && dueDate && startDate !== dueDate);
              const isSelected = isStart || isDue;
              const isInRange = Boolean(
                hasRange && startDate && dueDate && cell.iso > startDate && cell.iso < dueDate
              );
              const isToday = cell.iso === todayIso;

              const shapeClass = isInRange
                ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-text-primary)] rounded-none'
                : isSelected && hasRange
                ? isStart
                  ? 'bg-[var(--cu-accent)] text-white font-bold rounded-s-md rounded-e-none z-10'
                  : 'bg-[var(--cu-accent)] text-white font-bold rounded-e-md rounded-s-none z-10'
                : isSelected
                ? 'bg-[var(--cu-accent)] text-white font-bold rounded-md z-10'
                : isToday
                ? 'bg-rose-500 text-white font-bold rounded-full'
                : cell.inMonth
                ? 'text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] rounded-md'
                : 'text-[var(--cu-text-muted)]/50 hover:bg-black/[0.04] rounded-md';

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => applyDate(cell.iso)}
                  className={`min-h-10 md:min-h-8 md:h-8 text-[12px] tabular-nums flex items-center justify-center cursor-pointer transition-colors relative ${shapeClass}`}
                >
                  {cell.date.getDate()}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );

  if (isMobile) {
    return (
      <>
        {triggerEl}
        <ResponsiveOverlay
          open
          onOpenChange={handleOpenChange}
          dir={dir}
          kind="details"
          title={ariaLabel}
          bodyClassName="pt-3"
        >
          {pickerBody}
        </ResponsiveOverlay>
      </>
    );
  }

  return (
    <Popover open onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>{triggerEl}</PopoverTrigger>

      <PopoverContent
        ref={contentRef}
        data-work-popover="true"
        dir={dir}
        align={align}
        className="w-[496px] max-w-[calc(100vw-24px)] p-3 rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-xl text-[var(--cu-text-primary)] z-[var(--z-popover)]"
      >
        {pickerBody}
      </PopoverContent>
    </Popover>
  );
};
