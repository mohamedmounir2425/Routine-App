import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as Popover from '@radix-ui/react-popover';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  Calendar as CalendarIcon,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Hourglass,
  X,
} from 'lucide-react';
import {
  addDaysStr,
  parseLocalDateStr,
  toLocalDateStr,
} from '../../shared/calendar/calendarMath';
import {
  formatSmartEstimateDisplay,
  getSmartEstimateSuggestions,
} from '../../shared/calendar/smartEstimate';
import type { TaskPriority, TaskStatus } from '../../types/tasks';
import {
  AR_MONTHS,
  CAL_PRIORITY_LIST,
  CAL_PRIORITY_MAP,
  CAL_STATUS_LIST,
  CAL_STATUS_MAP,
} from './calendarAdapter';

const AR_DAY_HEADERS_SAT = ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'];

function formatDisplayDateAr(dateStr: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '';
  const dt = parseLocalDateStr(dateStr);
  return `${dt.getDate()} ${AR_MONTHS[dt.getMonth()]} ${dt.getFullYear()}`;
}

function formatDisplayTime(hhmm: string, format: '12h' | '24h' = '12h'): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!m) return hhmm;
  const h = Number(m[1]);
  const mins = m[2];
  if (format === '24h') return `${String(h).padStart(2, '0')}:${mins}`;
  const period = h >= 12 ? 'م' : 'ص';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mins} ${period}`;
}

function parseFlexibleTimeToHHmm(raw: string): string | null {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, '');
  if (!cleaned) return null;

  // 12h: "5pm", "5:30pm", "5:30م", "12:15am", "12ص"
  const m12 = /^(\d{1,2})(?::(\d{1,2}))?(am|pm|ص|م)$/.exec(cleaned);
  if (m12) {
    let h = Number(m12[1]);
    const min = Number(m12[2] ?? '0');
    const isPm = m12[3] === 'pm' || m12[3] === 'م';
    if (h < 1 || h > 12 || min < 0 || min > 59) return null;
    if (isPm && h !== 12) h += 12;
    if (!isPm && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }

  // 24h: "17:30", "9:05"
  const m24 = /^(\d{1,2}):(\d{1,2})$/.exec(cleaned);
  if (m24) {
    const h = Number(m24[1]);
    const min = Number(m24[2]);
    if (h < 0 || h > 23 || min < 0 || min > 59) return null;
    return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }

  return null;
}

const TIME_SLOTS_15: string[] = Array.from({ length: 96 }, (_, idx) => {
  const total = idx * 15;
  const h = String(Math.floor(total / 60)).padStart(2, '0');
  const m = String(total % 60).padStart(2, '0');
  return `${h}:${m}`;
});

// ============================================================================
// 1. Custom Date Picker (Radix Popover, modal={false}, ClickUp style)
// ============================================================================
export interface CalendarDatePickerControlProps {
  value: string;
  onChange: (dateStr: string) => void;
  minDate?: string;
  placeholder?: string;
  allowClear?: boolean;
  onClear?: () => void;
  className?: string;
}

export const CalendarDatePickerControl: React.FC<CalendarDatePickerControlProps> = ({
  value,
  onChange,
  minDate,
  placeholder = 'اختر التاريخ',
  allowClear = false,
  onClear,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const todayStr = useMemo(() => toLocalDateStr(new Date()), []);
  const initialDate = useMemo(
    () => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? parseLocalDateStr(value) : new Date()),
    [value]
  );
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());

  useEffect(() => {
    if (open) {
      const base = value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? parseLocalDateStr(value) : new Date();
      setViewYear(base.getFullYear());
      setViewMonth(base.getMonth());
    }
  }, [open, value]);

  const cells = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    // Saturday = 0 .. Friday = 6
    const offset = (first.getDay() + 1) % 7;
    const list: Array<{ day: number; dateStr: string } | null> = [];
    for (let i = 0; i < offset; i += 1) list.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      list.push({ day: d, dateStr: toLocalDateStr(new Date(viewYear, viewMonth, d)) });
    }
    return list;
  }, [viewYear, viewMonth]);

  const presets = useMemo(
    () => [
      { label: 'اليوم', dateStr: todayStr },
      { label: 'غداً', dateStr: addDaysStr(todayStr, 1) },
      { label: '+3 أيام', dateStr: addDaysStr(todayStr, 3) },
      { label: '+أسبوع', dateStr: addDaysStr(todayStr, 7) },
    ],
    [todayStr]
  );

  const pick = (next: string) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <Popover.Root modal={false} open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className={`h-8 px-2.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] hover:border-[var(--cu-accent-border)] text-[11px] font-bold flex items-center justify-between gap-1.5 cursor-pointer transition-colors min-w-0 ${
            value ? 'text-[var(--cu-text-primary)]' : 'text-[var(--cu-text-muted)]'
          } ${open ? 'border-[var(--cu-accent)] ring-1 ring-[var(--cu-accent)]/30' : ''} ${className}`}
        >
          <span className="flex items-center gap-1.5 min-w-0 truncate">
            <CalendarIcon className="w-3.5 h-3.5 text-[var(--cu-accent)] shrink-0" />
            <span className="truncate">{value ? formatDisplayDateAr(value) : placeholder}</span>
          </span>
          {allowClear && value && onClear && (
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                onClear();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.stopPropagation();
                  e.preventDefault();
                  onClear();
                }
              }}
              className="w-4 h-4 rounded-full hover:bg-[var(--cu-bg-surface-hover)] flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] shrink-0"
              aria-label="مسح التاريخ"
            >
              <X className="w-2.5 h-2.5" />
            </span>
          )}
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          dir="rtl"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          onPointerDownOutside={(e) => e.stopPropagation()}
          className="z-[235] w-[262px] rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-2.5 font-['Tajawal'] focus:outline-none"
        >
          {/* Presets */}
          <div className="flex flex-wrap gap-1 pb-2 mb-2 border-b border-[var(--cu-border)]">
            {presets.map((p) => {
              const disabled = Boolean(minDate && p.dateStr < minDate);
              const active = value === p.dateStr;
              return (
                <button
                  key={p.label}
                  type="button"
                  disabled={disabled}
                  onClick={() => pick(p.dateStr)}
                  className={`h-6 px-2 rounded-md border text-[10px] font-bold cursor-pointer transition-colors disabled:opacity-35 disabled:cursor-not-allowed ${
                    active
                      ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                      : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:border-[var(--cu-accent-border)]'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          {/* Month nav */}
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={() => {
                if (viewMonth === 0) {
                  setViewYear((y) => y - 1);
                  setViewMonth(11);
                } else {
                  setViewMonth((m) => m - 1);
                }
              }}
              aria-label="الشهر السابق"
              className="w-6 h-6 rounded-md border border-[var(--cu-border)] flex items-center justify-center text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-extrabold">
              {AR_MONTHS[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={() => {
                if (viewMonth === 11) {
                  setViewYear((y) => y + 1);
                  setViewMonth(0);
                } else {
                  setViewMonth((m) => m + 1);
                }
              }}
              aria-label="الشهر التالي"
              className="w-6 h-6 rounded-md border border-[var(--cu-border)] flex items-center justify-center text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Days grid */}
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {AR_DAY_HEADERS_SAT.map((d) => (
              <span key={d} className="text-[10px] font-bold text-[var(--cu-text-muted)] py-1">
                {d}
              </span>
            ))}
            {cells.map((cell, idx) => {
              if (!cell) return <span key={`e-${idx}`} />;
              const disabled = Boolean(minDate && cell.dateStr < minDate);
              const selected = value === cell.dateStr;
              const isToday = cell.dateStr === todayStr;
              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  disabled={disabled}
                  onClick={() => pick(cell.dateStr)}
                  className={`h-7 rounded-md text-[11px] font-bold tabular-nums cursor-pointer transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${
                    selected
                      ? 'bg-[var(--cu-accent)] text-white text-on-accent shadow-sm'
                      : isToday
                      ? 'border border-[var(--cu-cal-today-red)] text-[var(--cu-cal-today-red)]'
                      : 'text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)]'
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
};

// ============================================================================
// 2. Custom Time Picker (Radix Popover, modal={false}, 15-min slots + typing)
// ============================================================================
export interface CalendarTimePickerControlProps {
  value: string;
  onChange: (hhmm: string) => void;
  timeFormat?: '12h' | '24h';
  placeholder?: string;
  className?: string;
  dir?: 'ltr' | 'rtl';
}

export const CalendarTimePickerControl: React.FC<CalendarTimePickerControlProps> = ({
  value,
  onChange,
  timeFormat = '12h',
  placeholder = 'الوقت',
  className = '',
  dir = 'rtl',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const raf = requestAnimationFrame(() => {
      const active = listRef.current?.querySelector<HTMLButtonElement>('[data-active-slot="true"]');
      active?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(raf);
  }, [open]);

  const filteredSlots = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return TIME_SLOTS_15;
    return TIME_SLOTS_15.filter(
      (slot) =>
        slot.includes(q) || formatDisplayTime(slot, timeFormat).toLowerCase().includes(q)
    );
  }, [query, timeFormat]);

  const commitTyped = () => {
    const parsed = parseFlexibleTimeToHHmm(query);
    if (parsed) {
      onChange(parsed);
      setOpen(false);
    }
  };

  return (
    <Popover.Root modal={false} open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className={`h-8 px-2.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] hover:border-[var(--cu-accent-border)] text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors min-w-0 ${
            value ? 'text-[var(--cu-text-primary)]' : 'text-[var(--cu-text-muted)]'
          } ${open ? 'border-[var(--cu-accent)] ring-1 ring-[var(--cu-accent)]/30' : ''} ${className}`}
        >
          <Clock className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" />
          <span className="font-mono tabular-nums truncate">
            {value ? formatDisplayTime(value, timeFormat) : placeholder}
          </span>
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          data-work-nested-popover="true"
          dir={dir}
          align="start"
          sideOffset={6}
          collisionPadding={12}
          onPointerDownOutside={(e) => e.stopPropagation()}
          className="z-[235] w-44 rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-1.5 font-['Tajawal'] focus:outline-none"
        >
          <input
            type="text"
            dir={query ? 'auto' : dir}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitTyped();
              }
            }}
            placeholder={dir === 'rtl' ? 'مثال: 5:30pm أو 17:30' : 'e.g. 5:30pm or 17:30'}
            className="w-full h-7 px-2 mb-1.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[10px] font-mono text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)]"
          />
          <div ref={listRef} className="max-h-52 overflow-y-auto space-y-0.5 pe-0.5">
            {filteredSlots.map((slot) => {
              const active = slot === value;
              return (
                <button
                  key={slot}
                  type="button"
                  data-active-slot={active ? 'true' : undefined}
                  onClick={() => {
                    onChange(slot);
                    setOpen(false);
                  }}
                  className={`w-full h-7 px-2 rounded-md flex items-center justify-between text-[11px] font-mono cursor-pointer transition-colors ${
                    active
                      ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] font-extrabold'
                      : 'text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)]'
                  }`}
                >
                  <span>{formatDisplayTime(slot, timeFormat)}</span>
                  {active && <Check className="w-3 h-3" />}
                </button>
              );
            })}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
};

// ============================================================================
// 3. ClickUp Status Dropdown (Radix DropdownMenu, modal={false})
// ============================================================================
export interface CalendarStatusDropdownProps {
  value: TaskStatus;
  onChange: (status: TaskStatus) => void;
  className?: string;
}

export const CalendarStatusDropdown: React.FC<CalendarStatusDropdownProps> = ({
  value,
  onChange,
  className = '',
}) => {
  const current = CAL_STATUS_MAP[value] ?? CAL_STATUS_MAP.TODO;

  return (
    <DropdownMenu.Root modal={false} dir="rtl">
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className={`h-8 px-2.5 rounded-lg border text-[11px] font-extrabold flex items-center justify-between gap-1.5 cursor-pointer transition-opacity hover:opacity-90 min-w-0 ${className}`}
          style={{
            backgroundColor: current.softBg,
            borderColor: current.color,
            color: current.color,
          }}
        >
          <span className="flex items-center gap-1.5 min-w-0 truncate">
            <span
              className="w-2.5 h-2.5 rounded-[3px] shrink-0"
              style={{ backgroundColor: current.color }}
            />
            <span className="truncate">{current.labelAr}</span>
          </span>
          <ChevronDown className="w-3 h-3 shrink-0 opacity-80" />
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className="z-[235] min-w-[164px] rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-1 font-['Tajawal']"
        >
          {CAL_STATUS_LIST.map((st) => {
            const active = st.key === value;
            return (
              <DropdownMenu.Item
                key={st.key}
                onSelect={() => onChange(st.key)}
                className={`h-8 px-2.5 rounded-lg flex items-center justify-between gap-2 text-[11px] font-bold cursor-pointer outline-none ${
                  active
                    ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-text-primary)]'
                    : 'hover:bg-[var(--cu-bg-surface-hover)] focus:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-primary)]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                    style={{ backgroundColor: st.color }}
                  />
                  {st.labelAr}
                </span>
                {active && <Check className="w-3.5 h-3.5 text-[var(--cu-accent)]" />}
              </DropdownMenu.Item>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
};

// ============================================================================
// 4. ClickUp Priority Dropdown (Radix DropdownMenu, modal={false})
// ============================================================================
export interface CalendarPriorityDropdownProps {
  value: TaskPriority;
  onChange: (priority: TaskPriority) => void;
  className?: string;
}

export const CalendarPriorityDropdown: React.FC<CalendarPriorityDropdownProps> = ({
  value,
  onChange,
  className = '',
}) => {
  const current = CAL_PRIORITY_MAP[value] ?? CAL_PRIORITY_MAP.medium;

  return (
    <DropdownMenu.Root modal={false} dir="rtl">
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className={`h-8 px-2.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] hover:border-[var(--cu-accent-border)] text-[11px] font-bold text-[var(--cu-text-primary)] flex items-center justify-between gap-1.5 cursor-pointer transition-colors min-w-0 ${className}`}
        >
          <span className="flex items-center gap-1.5 min-w-0 truncate">
            <Flag
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: current.color, fill: current.color }}
            />
            <span className="truncate">{current.labelAr}</span>
          </span>
          <ChevronDown className="w-3 h-3 shrink-0 text-[var(--cu-text-muted)]" />
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className="z-[235] min-w-[144px] rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-1 font-['Tajawal']"
        >
          {CAL_PRIORITY_LIST.map((pr) => {
            const active = pr.key === value;
            return (
              <DropdownMenu.Item
                key={pr.key}
                onSelect={() => onChange(pr.key)}
                className={`h-8 px-2.5 rounded-lg flex items-center justify-between gap-2 text-[11px] font-bold cursor-pointer outline-none ${
                  active
                    ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-text-primary)]'
                    : 'hover:bg-[var(--cu-bg-surface-hover)] focus:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-primary)]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Flag
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: pr.color, fill: pr.color }}
                  />
                  {pr.labelAr}
                </span>
                {active && <Check className="w-3.5 h-3.5 text-[var(--cu-accent)]" />}
              </DropdownMenu.Item>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
};

// ============================================================================
// 5. Generic Styled Dropdown Select (replaces ALL native <select> elements)
// ============================================================================
export interface CalendarSelectOption<T extends string> {
  value: T;
  label: string;
  dotColor?: string;
  emoji?: string;
}

export interface CalendarSelectDropdownProps<T extends string> {
  value: T;
  options: CalendarSelectOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  emptyHint?: string;
  className?: string;
}

export function CalendarSelectDropdown<T extends string>({
  value,
  options,
  onChange,
  placeholder = 'اختر...',
  emptyHint,
  className = '',
}: CalendarSelectDropdownProps<T>) {
  const activeOption = options.find((o) => o.value === value);
  const hasRealOptions = options.some((o) => o.value !== '');

  return (
    <DropdownMenu.Root modal={false} dir="rtl">
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className={`h-8 px-2.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] hover:border-[var(--cu-accent-border)] text-[11px] font-bold text-[var(--cu-text-primary)] flex items-center justify-between gap-1.5 cursor-pointer transition-colors min-w-0 ${className}`}
        >
          <span className="flex items-center gap-1.5 min-w-0 truncate">
            {activeOption?.emoji && <span className="shrink-0">{activeOption.emoji}</span>}
            {activeOption?.dotColor && (
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: activeOption.dotColor }}
              />
            )}
            <span className="truncate">{activeOption?.label ?? placeholder}</span>
          </span>
          <ChevronDown className="w-3.5 h-3.5 shrink-0 text-[var(--cu-text-muted)]" />
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className="z-[235] min-w-[168px] max-h-60 overflow-y-auto rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-1 font-['Tajawal']"
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <DropdownMenu.Item
                key={opt.value || '__empty__'}
                onSelect={() => onChange(opt.value)}
                className={`h-8 px-2.5 rounded-lg flex items-center justify-between gap-2 text-[11px] font-bold cursor-pointer outline-none ${
                  active
                    ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                    : 'hover:bg-[var(--cu-bg-surface-hover)] focus:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-primary)]'
                }`}
              >
                <span className="flex items-center gap-1.5 truncate">
                  {opt.emoji && <span className="shrink-0">{opt.emoji}</span>}
                  {opt.dotColor && (
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: opt.dotColor }}
                    />
                  )}
                  <span className="truncate">{opt.label}</span>
                </span>
                {active && <Check className="w-3.5 h-3.5 shrink-0" />}
              </DropdownMenu.Item>
            );
          })}
          {emptyHint && !hasRealOptions && (
            <div className="px-2.5 py-1.5 mt-1 border-t border-[var(--cu-border)] text-[10px] text-[var(--cu-text-muted)] leading-snug">
              {emptyHint}
            </div>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

// ============================================================================
// 6. Smart Time Estimate Input (natural typing + autocomplete dropdown)
// ============================================================================
export interface SmartTimeEstimateInputProps {
  value?: number;
  onChange: (minutes: number | undefined) => void;
  placeholder?: string;
  className?: string;
}

export const SmartTimeEstimateInput: React.FC<SmartTimeEstimateInputProps> = ({
  value,
  onChange,
  placeholder = 'المدة (مثال: 23 أو 2h أو 30m)',
  className = '',
}) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(0);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [dropdownRect, setDropdownRect] = useState<{ left: number; top: number; width: number } | null>(null);

  const suggestions = useMemo(() => getSmartEstimateSuggestions(draft), [draft]);

  useEffect(() => {
    setHighlightIdx(0);
  }, [draft, focused]);

  useLayoutEffect(() => {
    if (!focused || !wrapperRef.current) {
      setDropdownRect(null);
      return;
    }
    const update = () => {
      if (!wrapperRef.current) return;
      const r = wrapperRef.current.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const width = Math.max(r.width, 224);
      const left = Math.max(12, Math.min(r.right - width, vw - width - 12));
      const estHeight = 230;
      const top = r.bottom + 4 + estHeight > vh ? Math.max(12, r.top - estHeight - 4) : r.bottom + 4;
      setDropdownRect({ left, top, width });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [focused, suggestions.length]);

  const applyMinutes = (mins: number) => {
    onChange(mins);
    setDraft('');
    setFocused(false);
  };

  const displayText = focused
    ? draft
    : value && value > 0
    ? formatSmartEstimateDisplay(value)
    : '';

  return (
    <div ref={wrapperRef} className={`relative ${className}`}>
      <div
        className={`h-8 px-2 rounded-lg border bg-[var(--cu-bg-input)] flex items-center gap-1.5 transition-colors ${
          focused
            ? 'border-[var(--cu-accent)] ring-1 ring-[var(--cu-accent)]/30'
            : 'border-[var(--cu-border)] hover:border-[var(--cu-accent-border)]'
        }`}
      >
        <Hourglass className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" />
        <input
          type="text"
          value={displayText}
          onFocus={() => {
            setFocused(true);
            setDraft('');
          }}
          onBlur={() => {
            // Allow option click (onMouseDown) to run before closing
            setTimeout(() => setFocused(false), 120);
          }}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (!focused) return;
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setHighlightIdx((i) => Math.min(suggestions.length - 1, i + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setHighlightIdx((i) => Math.max(0, i - 1));
            } else if (e.key === 'Enter' && draft.trim()) {
              e.preventDefault();
              const chosen = suggestions[highlightIdx] ?? suggestions[0];
              if (chosen) applyMinutes(chosen.minutes);
            } else if (e.key === 'Escape') {
              e.stopPropagation();
              setDraft('');
              setFocused(false);
            }
          }}
          placeholder={placeholder}
          className="flex-1 min-w-0 bg-transparent text-[11px] font-bold text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] placeholder:font-medium focus:outline-none"
        />
        {value && value > 0 && !focused && (
          <button
            type="button"
            onClick={() => onChange(undefined)}
            aria-label="مسح المدة"
            className="w-4 h-4 rounded-full hover:bg-[var(--cu-bg-surface-hover)] flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-pointer shrink-0"
          >
            <X className="w-2.5 h-2.5" />
          </button>
        )}
      </div>

      {focused && suggestions.length > 0 && dropdownRect && typeof document !== 'undefined' &&
        createPortal(
          <div
            dir="rtl"
            style={{
              left: dropdownRect.left,
              top: dropdownRect.top,
              width: dropdownRect.width,
            }}
            className="fixed z-[240] rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-1 font-['Tajawal']"
          >
            <div className="px-2 py-1 text-[9px] font-bold text-[var(--cu-text-muted)]">
              {draft.trim() ? 'اقتراحات المدة' : 'أوقات سريعة (أو اكتب 23 / 2h / 30m)'}
            </div>
            {suggestions.map((s, idx) => (
              <button
                key={s.minutes}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  applyMinutes(s.minutes);
                }}
                className={`w-full h-7 px-2 rounded-md flex items-center justify-between gap-2 text-[11px] cursor-pointer transition-colors ${
                  idx === highlightIdx
                    ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] font-extrabold'
                    : 'text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] font-bold'
                }`}
              >
                <span className="truncate">{s.labelAr}</span>
                <span className="text-[10px] font-mono text-[var(--cu-text-muted)] shrink-0">
                  {s.labelEn}
                </span>
              </button>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
};
