import React, { useMemo, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import {
  addDaysStr,
  parseLocalDateStr,
  toLocalDateStr,
} from '../../shared/calendar/calendarMath';
import {
  AR_GANTT_MONTHS,
  computeDateRangePresets,
  formatSmartDueDateAr,
} from '../../shared/gantt/ganttMath';
import type { GanttWeekStart } from '../../shared/gantt/ganttTypes';

export interface GanttDateRangePickerProps {
  startDate?: string | null;
  dueDate?: string | null;
  todayStr: string;
  weekStartsOn: GanttWeekStart;
  isDone?: boolean;
  disabled?: boolean;
  compact?: boolean;
  onChangeRange: (startDate: string | null, dueDate: string | null) => void;
  className?: string;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const WEEKDAY_HEADERS_SAT = ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'];
const WEEKDAY_HEADERS_SUN = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];

function isValidIso(dateStr?: string | null): dateStr is string {
  return typeof dateStr === 'string' && ISO_DATE_RE.test(dateStr);
}

function formatFullDateAr(dateStr?: string | null): string {
  if (!isValidIso(dateStr)) return '';
  const dt = parseLocalDateStr(dateStr);
  return `${dt.getDate()} ${AR_GANTT_MONTHS[dt.getMonth()]} ${dt.getFullYear()}`;
}

function buildMonthGrid(
  year: number,
  monthIndex: number,
  weekStartsOn: GanttWeekStart
): Array<{ dateStr: string; day: number; inMonth: boolean }> {
  const firstOfMonth = new Date(year, monthIndex, 1, 0, 0, 0, 0);
  const offset = (firstOfMonth.getDay() - weekStartsOn + 7) % 7;
  const gridStart = addDaysStr(toLocalDateStr(firstOfMonth), -offset);

  const cells: Array<{ dateStr: string; day: number; inMonth: boolean }> = [];
  for (let i = 0; i < 42; i += 1) {
    const dateStr = addDaysStr(gridStart, i);
    const dt = parseLocalDateStr(dateStr);
    cells.push({
      dateStr,
      day: dt.getDate(),
      inMonth: dt.getMonth() === monthIndex,
    });
  }
  return cells;
}

function normalizeAndApply(
  field: 'start' | 'due',
  pickedDate: string,
  curStart: string | null,
  curDue: string | null
): { nextStart: string | null; nextDue: string | null } {
  if (field === 'start') {
    if (curDue && pickedDate > curDue) {
      return { nextStart: curDue, nextDue: pickedDate };
    }
    return { nextStart: pickedDate, nextDue: curDue };
  }
  // field === 'due'
  if (curStart && pickedDate < curStart) {
    return { nextStart: pickedDate, nextDue: curStart };
  }
  return { nextStart: curStart, nextDue: pickedDate };
}

export const GanttDateRangePicker: React.FC<GanttDateRangePickerProps> = ({
  startDate = null,
  dueDate = null,
  todayStr,
  weekStartsOn,
  isDone = false,
  disabled = false,
  compact = false,
  onChangeRange,
  className = '',
}) => {
  const safeStart = isValidIso(startDate) ? startDate : null;
  const safeDue = isValidIso(dueDate) ? dueDate : null;

  const [open, setOpen] = useState(false);
  const [activeField, setActiveField] = useState<'start' | 'due'>('due');
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);
  const [viewMonth, setViewMonth] = useState<{ year: number; month: number }>(() => {
    const base = parseLocalDateStr(safeDue || safeStart || todayStr);
    return { year: base.getFullYear(), month: base.getMonth() };
  });

  const presets = useMemo(
    () => computeDateRangePresets(todayStr, weekStartsOn),
    [todayStr, weekStartsOn]
  );

  const weekdayHeaders =
    weekStartsOn === 6 ? WEEKDAY_HEADERS_SAT : WEEKDAY_HEADERS_SUN;

  const monthCells = useMemo(
    () => buildMonthGrid(viewMonth.year, viewMonth.month, weekStartsOn),
    [viewMonth.year, viewMonth.month, weekStartsOn]
  );

  const dueMeta = useMemo(
    () => formatSmartDueDateAr(safeDue, todayStr),
    [safeDue, todayStr]
  );

  const handleOpenChange = (nextOpen: boolean) => {
    if (disabled) return;
    setOpen(nextOpen);
    setHoveredDate(null);
    if (nextOpen) {
      let initialField: 'start' | 'due';
      if (safeDue && !safeStart) {
        initialField = 'start';
      } else {
        initialField = !safeStart ? 'start' : 'due';
      }
      setActiveField(initialField);
      const focusStr =
        (initialField === 'start' ? safeStart : safeDue) ||
        safeDue ||
        safeStart ||
        todayStr;
      const dt = parseLocalDateStr(focusStr);
      setViewMonth({ year: dt.getFullYear(), month: dt.getMonth() });
    }
  };

  const shiftMonth = (delta: number) => {
    setViewMonth((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const applyDate = (dateStr: string, fromPreset = false) => {
    const { nextStart, nextDue } = normalizeAndApply(
      activeField,
      dateStr,
      safeStart,
      safeDue
    );
    onChangeRange(nextStart, nextDue);

    // Jump calendar view to the chosen date when picking from presets
    if (fromPreset) {
      const dt = parseLocalDateStr(dateStr);
      setViewMonth({ year: dt.getFullYear(), month: dt.getMonth() });
    }

    if (activeField === 'start' && !safeDue) {
      setActiveField('due');
    } else if (!fromPreset && activeField === 'start') {
      setActiveField('due');
    }
  };

  // Range preview calculation (actual endpoints + hover preview between fixed bound & cursor)
  const previewBounds = useMemo<{
    lo: string | null;
    hi: string | null;
    isPreview: boolean;
  }>(() => {
    if (hoveredDate) {
      const anchor = activeField === 'start' ? safeDue : safeStart;
      if (anchor) {
        return {
          lo: anchor <= hoveredDate ? anchor : hoveredDate,
          hi: anchor <= hoveredDate ? hoveredDate : anchor,
          isPreview: true,
        };
      }
    }
    if (safeStart && safeDue) {
      return {
        lo: safeStart <= safeDue ? safeStart : safeDue,
        hi: safeStart <= safeDue ? safeDue : safeStart,
        isPreview: false,
      };
    }
    return { lo: null, hi: null, isPreview: false };
  }, [hoveredDate, activeField, safeStart, safeDue]);

  const triggerColorClass =
    dueMeta.isOverdue && !isDone
      ? 'text-rose-500'
      : dueMeta.isToday
      ? 'text-[var(--cu-accent)]'
      : 'text-[var(--cu-text-muted)]';

  return (
    <Popover.Root modal={false} open={open} onOpenChange={handleOpenChange}>
      <Popover.Trigger asChild>
        <button
          type="button"
          disabled={disabled}
          onClick={(e) => e.stopPropagation()}
          title={
            safeStart || safeDue
              ? `${formatFullDateAr(safeStart) || 'بدون بداية'} ← ${formatFullDateAr(safeDue) || 'بدون استحقاق'}`
              : 'تحديد نطاق التاريخ'
          }
          className={`inline-flex items-center justify-center gap-1 rounded-md border border-transparent bg-transparent hover:border-[var(--cu-border)] hover:bg-[var(--cu-bg-surface-hover)] transition-colors font-bold truncate cursor-pointer disabled:opacity-60 disabled:cursor-default ${
            compact ? 'h-5 px-1 text-[9.5px]' : 'h-6 px-1.5 text-[10px]'
          } ${triggerColorClass} ${className}`}
        >
          {dueMeta.label ? (
            <span className="truncate">{dueMeta.label}</span>
          ) : (
            <>
              <CalendarIcon className={compact ? 'w-2.5 h-2.5 opacity-60' : 'w-3 h-3 opacity-60'} />
              <span>—</span>
            </>
          )}
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          dir="rtl"
          align="end"
          sideOffset={6}
          collisionPadding={12}
          onClick={(e) => e.stopPropagation()}
          className="z-[255] w-[460px] max-w-[95vw] rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] font-['Tajawal'] overflow-hidden focus:outline-none"
        >
          {/* Top bar: Start & Due field cards aligned with Presets & Calendar columns */}
          <div className="border-b border-[var(--cu-border)] bg-[var(--cu-bg-surface)]/70 grid grid-cols-2 sm:grid-cols-[192px_1fr]">
            {/* Start Date Card */}
            <div className="p-2 sm:border-e border-[var(--cu-border)]">
              <div
                className={`flex items-center justify-between gap-1 rounded-lg border px-2.5 py-1.5 transition-colors ${
                  activeField === 'start'
                    ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)]/50 ring-1 ring-[var(--cu-accent)]/40'
                    : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:border-[var(--cu-border-strong)]'
                }`}
              >
              <button
                type="button"
                onClick={() => {
                  setActiveField('start');
                  if (safeStart) {
                    const dt = parseLocalDateStr(safeStart);
                    setViewMonth({ year: dt.getFullYear(), month: dt.getMonth() });
                  }
                }}
                className="flex-1 min-w-0 text-start cursor-pointer"
              >
                <div className="text-[9.5px] font-bold text-[var(--cu-text-muted)]">
                  تاريخ البداية
                </div>
                <div
                  className={`text-[11px] font-extrabold truncate ${
                    safeStart
                      ? 'text-[var(--cu-text-primary)]'
                      : 'text-[var(--cu-text-muted)]/80 font-semibold'
                  }`}
                >
                  {safeStart ? formatFullDateAr(safeStart) : 'اختر البداية'}
                </div>
              </button>
              {safeStart && (
                <button
                  type="button"
                  aria-label="مسح تاريخ البداية"
                  onClick={() => onChangeRange(null, safeDue)}
                  className="w-5 h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer shrink-0"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
              </div>
            </div>

            {/* Due Date Card */}
            <div className="p-2">
              <div
                className={`flex items-center justify-between gap-1 rounded-lg border px-2.5 py-1.5 transition-colors ${
                  activeField === 'due'
                    ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)]/50 ring-1 ring-[var(--cu-accent)]/40'
                    : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:border-[var(--cu-border-strong)]'
                }`}
              >
              <button
                type="button"
                onClick={() => {
                  setActiveField('due');
                  if (safeDue) {
                    const dt = parseLocalDateStr(safeDue);
                    setViewMonth({ year: dt.getFullYear(), month: dt.getMonth() });
                  }
                }}
                className="flex-1 min-w-0 text-start cursor-pointer"
              >
                <div className="text-[9.5px] font-bold text-[var(--cu-text-muted)]">
                  تاريخ الاستحقاق
                </div>
                <div
                  className={`text-[11px] font-extrabold truncate ${
                    safeDue
                      ? 'text-[var(--cu-text-primary)]'
                      : 'text-[var(--cu-text-muted)]/80 font-semibold'
                  }`}
                >
                  {safeDue ? formatFullDateAr(safeDue) : 'اختر الاستحقاق'}
                </div>
              </button>
              {safeDue && (
                <button
                  type="button"
                  aria-label="مسح تاريخ الاستحقاق"
                  onClick={() => onChangeRange(safeStart, null)}
                  className="w-5 h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer shrink-0"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
              </div>
            </div>
          </div>

          {/* Body: Presets column + Monthly Calendar Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-[192px_1fr]">
            {/* Presets Column */}
            <div className="border-b sm:border-b-0 sm:border-e border-[var(--cu-border)] p-2 flex sm:flex-col gap-0.5 overflow-x-auto sm:overflow-visible">
              {presets.map((preset) => {
                const isSelected =
                  (activeField === 'start' && safeStart === preset.dateStr) ||
                  (activeField === 'due' && safeDue === preset.dateStr);
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => applyDate(preset.dateStr, true)}
                    className={`shrink-0 sm:w-full h-8 px-2.5 rounded-lg flex items-center justify-between gap-2 text-[11px] transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] font-extrabold'
                        : 'text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] font-bold'
                    }`}
                  >
                    <span className="truncate whitespace-nowrap">{preset.label}</span>
                    <span className="text-[9.5px] font-semibold text-[var(--cu-text-muted)] whitespace-nowrap hidden sm:inline">
                      {preset.shortDateAr}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Monthly Calendar Grid */}
            <div
              className="flex-1 min-w-0 p-2.5"
              onMouseLeave={() => setHoveredDate(null)}
            >
              {/* Month/Year Header */}
              <div className="flex items-center justify-between mb-2">
                <button
                  type="button"
                  aria-label="الشهر السابق"
                  onClick={() => shiftMonth(-1)}
                  className="w-7 h-7 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:bg-[var(--cu-bg-surface-hover)] flex items-center justify-center text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <span className="text-xs font-extrabold text-[var(--cu-text-primary)]">
                  {AR_GANTT_MONTHS[viewMonth.month]} {viewMonth.year}
                </span>
                <button
                  type="button"
                  aria-label="الشهر التالي"
                  onClick={() => shiftMonth(1)}
                  className="w-7 h-7 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:bg-[var(--cu-bg-surface-hover)] flex items-center justify-center text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Weekday Headers */}
              <div className="grid grid-cols-7 gap-0.5 mb-1">
                {weekdayHeaders.map((dayLabel, idx) => (
                  <div
                    key={`${dayLabel}-${idx}`}
                    className="h-6 flex items-center justify-center text-[10px] font-bold text-[var(--cu-text-muted)]"
                  >
                    {dayLabel}
                  </div>
                ))}
              </div>

              {/* Day Cells */}
              <div className="grid grid-cols-7 gap-0.5">
                {monthCells.map((cell) => {
                  const isStart = safeStart === cell.dateStr;
                  const isDue = safeDue === cell.dateStr;
                  const isEndpoint = isStart || isDue;
                  const isToday = cell.dateStr === todayStr;

                  const isInRange = Boolean(
                    previewBounds.lo &&
                      previewBounds.hi &&
                      cell.dateStr > previewBounds.lo &&
                      cell.dateStr < previewBounds.hi
                  );

                  let cellClass =
                    'h-8 rounded-[5px] text-[11px] tabular-nums flex items-center justify-center transition-colors cursor-pointer ';

                  if (isEndpoint) {
                    cellClass +=
                      'bg-[var(--cu-accent)] text-white text-on-accent font-extrabold rounded-[5px]';
                  } else if (isInRange) {
                    cellClass +=
                      'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] font-bold rounded-[3px]';
                  } else if (isToday) {
                    cellClass +=
                      'ring-1 ring-[var(--cu-gantt-today-red)] text-[var(--cu-gantt-today-red)] font-extrabold hover:bg-[var(--cu-bg-surface-hover)]';
                  } else if (!cell.inMonth) {
                    cellClass +=
                      'text-[var(--cu-text-muted)]/45 font-medium hover:bg-[var(--cu-bg-surface-hover)]';
                  } else {
                    cellClass +=
                      'text-[var(--cu-text-primary)] font-semibold hover:bg-[var(--cu-bg-surface-hover)]';
                  }

                  return (
                    <button
                      key={cell.dateStr}
                      type="button"
                      onMouseEnter={() => setHoveredDate(cell.dateStr)}
                      onClick={() => applyDate(cell.dateStr, false)}
                      className={cellClass}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="px-3 py-2 border-t border-[var(--cu-border)] bg-[var(--cu-bg-surface)]/60 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onChangeRange(null, null);
                setActiveField('start');
              }}
              className="h-7 px-2.5 rounded-lg text-[11px] font-bold text-[var(--cu-text-muted)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer transition-colors"
            >
              مسح الكل
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="h-7 px-4 rounded-lg bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-on-accent text-[11px] font-extrabold cursor-pointer transition-colors"
            >
              تم
            </button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
};
