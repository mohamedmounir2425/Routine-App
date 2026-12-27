import { useMemo, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useBackClose } from '../../hooks/useBackClose';
import { cn } from '../../lib/utils';
import { Button } from './button';
import { Popover, PopoverContent, PopoverTrigger } from './popover';

export interface DatePickerProps {
  value: string | null;
  onChange: (next: string | null) => void;
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  showExpiryPresets?: boolean;
  /** `expiry`: +3 days / +week / +month... `schedule`: today / tomorrow / +3 days / +week / +month */
  presetContext?: 'expiry' | 'schedule';
  className?: string;
}

const WEEKDAYS_AR = ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'];

type DatePreset = { label: string; days?: number; months?: number };

const EXPIRY_PRESETS: readonly DatePreset[] = [
  { label: '+ 3 أيام', days: 3 },
  { label: '+ أسبوع', days: 7 },
  { label: '+ شهر', months: 1 },
  { label: '+ 3 شهور', months: 3 },
  { label: '+ 6 شهور', months: 6 },
];

const SCHEDULE_PRESETS: readonly DatePreset[] = [
  { label: 'اليوم', days: 0 },
  { label: 'بكرة', days: 1 },
  { label: '+ 3 أيام', days: 3 },
  { label: '+ أسبوع', days: 7 },
  { label: '+ شهر', months: 1 },
];

function parseIsoDate(iso: string | null): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (
    date.getFullYear() !== y ||
    date.getMonth() !== m - 1 ||
    date.getDate() !== d
  ) {
    return null;
  }
  return date;
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayIso(): string {
  return toIsoDate(new Date());
}

function addOffsetToToday(offset: { days?: number; months?: number }): string {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  if (offset.days) date.setDate(date.getDate() + offset.days);
  if (offset.months) date.setMonth(date.getMonth() + offset.months);
  return toIsoDate(date);
}

const monthYearFormatter = new Intl.DateTimeFormat('ar-EG', {
  month: 'long',
  year: 'numeric',
});

const displayFormatter = new Intl.DateTimeFormat('ar-EG', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

interface CalendarPanelProps {
  value: string | null;
  onSelect: (iso: string | null) => void;
  showExpiryPresets: boolean;
}

function CalendarPanel({ value, onSelect, showExpiryPresets }: CalendarPanelProps) {
  const initialDate = parseIsoDate(value) ?? new Date();
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const todayIso = getTodayIso();

  const cells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    // Saturday = 0, Sunday = 1, ..., Friday = 6 (matches WEEKDAYS_AR)
    const startOffset = (firstOfMonth.getDay() + 1) % 7;

    const list: Array<{ day: number; iso: string } | null> = [];
    for (let i = 0; i < startOffset; i++) list.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      list.push({ day: d, iso: toIsoDate(new Date(viewYear, viewMonth, d)) });
    }
    return list;
  }, [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear(y => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth(m => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear(y => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth(m => m + 1);
    }
  };

  const monthLabel = monthYearFormatter.format(new Date(viewYear, viewMonth, 1));

  return (
    <div
      dir="rtl"
      data-vaul-no-drag
      onPointerDown={e => e.stopPropagation()}
      className="flex flex-col gap-3 select-none"
    >
      {/* Quick 1-Tap Expiry Presets */}
      {showExpiryPresets && (
        <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5">
          {EXPIRY_PRESETS.map(preset => {
            const presetIso = addOffsetToToday(preset);
            const active = value === presetIso;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => onSelect(presetIso)}
                className={cn(
                  'snap-start shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer',
                  active
                    ? 'border-primary bg-primary/14 text-primary'
                    : 'border-border bg-muted/50 text-muted-foreground hover:border-primary/40 hover:text-foreground'
                )}
              >
                {preset.label}
              </button>
            );
          })}
          {value && (
            <button
              type="button"
              onClick={() => onSelect(null)}
              className="snap-start shrink-0 rounded-full border border-destructive/25 bg-destructive/10 px-2.5 py-1 text-[11px] font-bold text-destructive hover:bg-destructive/18 cursor-pointer"
            >
              مسح
            </button>
          )}
        </div>
      )}

      {/* Month / Year Navigation Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={goPrevMonth}
          aria-label="الشهر السابق"
          className="grid size-8 place-items-center rounded-lg border border-border bg-muted/45 text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground cursor-pointer"
        >
          <ChevronRight className="size-4" />
        </button>

        <span className="text-xs font-extrabold text-foreground">{monthLabel}</span>

        <button
          type="button"
          onClick={goNextMonth}
          aria-label="الشهر التالي"
          className="grid size-8 place-items-center rounded-lg border border-border bg-muted/45 text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground cursor-pointer"
        >
          <ChevronLeft className="size-4" />
        </button>
      </div>

      {/* RTL 7-Column Weekday Grid */}
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS_AR.map(wd => (
          <span
            key={wd}
            className="py-1 text-[11px] font-bold text-muted-foreground"
          >
            {wd}
          </span>
        ))}
        {cells.map((cell, idx) => {
          if (!cell) return <span key={`empty-${idx}`} />;
          const isSelected = value === cell.iso;
          const isToday = todayIso === cell.iso;
          return (
            <button
              key={cell.iso}
              type="button"
              onClick={() => onSelect(cell.iso)}
              className={cn(
                'grid h-9 w-full place-items-center rounded-lg text-xs font-bold tabular-nums transition-all active:scale-95 cursor-pointer',
                isSelected
                  ? 'bg-primary text-primary-foreground shadow-2xs'
                  : isToday
                    ? 'border border-primary/50 bg-primary/8 text-primary'
                    : 'text-foreground hover:bg-muted'
              )}
            >
              {cell.day}
            </button>
          );
        })}
      </div>

      {/* Footer Quick Actions */}
      <div className="flex items-center justify-between border-t border-border/60 pt-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onSelect(todayIso)}
          className="h-8 px-2.5 text-xs font-bold text-primary"
        >
          اليوم
        </Button>
        {value && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onSelect(null)}
            className="h-8 px-2.5 text-xs font-bold text-muted-foreground hover:text-destructive"
          >
            إزالة التاريخ
          </Button>
        )}
      </div>
    </div>
  );
}

/**
 * Reusable Arabic RTL Date Picker.
 * Keeps quick expiry preset chips visible directly below the trigger.
 * Opens the calendar in a `shadcn Popover` on desktop (`>= 768px`) and a
 * nested Radix `Dialog` bottom sheet on mobile (`< 768px`) so it stacks cleanly
 * above `vaul` Drawers without click-through or blocked interactions.
 */
export function DatePicker({
  value,
  onChange,
  placeholder = 'اختر التاريخ…',
  disabled = false,
  ariaLabel,
  showExpiryPresets = true,
  presetContext = 'expiry',
  className,
}: DatePickerProps) {
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);

  useBackClose(open, () => setOpen(false), isMobile);

  const presets = presetContext === 'schedule' ? SCHEDULE_PRESETS : EXPIRY_PRESETS;
  const parsed = parseIsoDate(value);
  const labelText = parsed ? displayFormatter.format(parsed) : placeholder;

  const handleSelect = (next: string | null) => {
    onChange(next);
    setOpen(false);
  };

  const presetStrip = showExpiryPresets ? (
    <div className="mt-2 flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5 sm:flex-wrap">
      {presets.map(preset => {
        const presetIso = addOffsetToToday(preset);
        const active = value === presetIso;
        return (
          <button
            key={preset.label}
            type="button"
            disabled={disabled}
            onClick={() => onChange(presetIso)}
            className={cn(
              'snap-start shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50',
              active
                ? 'border-space-border bg-space-soft text-space-text'
                : 'border-border-default bg-bg-subtle text-text-muted hover:border-space-border hover:text-text-primary'
            )}
          >
            {preset.label}
          </button>
        );
      })}
      {value && !disabled && (
        <button
          type="button"
          onClick={() => onChange(null)}
          className="snap-start shrink-0 rounded-full border border-danger-border bg-danger-soft px-2.5 py-1 text-[11px] font-bold text-danger-text hover:opacity-90 cursor-pointer"
        >
          مسح
        </button>
      )}
    </div>
  ) : null;

  const triggerButton = (
    <button
      type="button"
      disabled={disabled}
      aria-label={ariaLabel}
      aria-expanded={open}
      onClick={isMobile ? () => setOpen(v => !v) : undefined}
      className={cn(
        'flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-input bg-card px-3.5 text-start text-sm font-medium shadow-2xs transition-colors hover:border-primary/45 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/35 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer',
        parsed ? 'text-foreground' : 'text-muted-foreground',
        open && 'border-primary ring-2 ring-ring/25',
        className
      )}
    >
      <span className="flex min-w-0 items-center gap-2 truncate">
        <Calendar className="size-4 shrink-0 text-primary" />
        <span className="truncate">{labelText}</span>
      </span>
      {value && !disabled && (
        <span
          role="button"
          tabIndex={0}
          aria-label="مسح التاريخ"
          onClick={e => {
            e.stopPropagation();
            onChange(null);
          }}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.stopPropagation();
              e.preventDefault();
              onChange(null);
            }
          }}
          className="grid size-6 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground hover:text-foreground"
        >
          <X className="size-3.5" />
        </span>
      )}
    </button>
  );

  if (isMobile) {
    return (
      <div className="flex flex-col" data-vaul-no-drag>
        {triggerButton}
        {presetStrip}
        <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay
              data-vaul-no-drag
              className="fixed inset-0 z-[var(--z-popover)] pointer-events-auto bg-[var(--bg-overlay)] backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
            />
            <DialogPrimitive.Content
              dir="rtl"
              data-vaul-no-drag
              aria-describedby={undefined}
              className="fixed inset-x-0 bottom-0 z-[calc(var(--z-popover)+1)] mx-auto w-full max-w-md pointer-events-auto rounded-t-3xl border-t border-border-default bg-popover p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-popover-foreground shadow-[var(--shadow-elevated)] outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom-4 data-[state=open]:slide-in-from-bottom-4 duration-200"
            >
              <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-border-default" />
              <div className="mb-3 flex items-center justify-between gap-2">
                <DialogPrimitive.Title className="text-sm font-extrabold text-text-primary">
                  {ariaLabel || 'اختر التاريخ'}
                </DialogPrimitive.Title>
                <DialogPrimitive.Close asChild>
                  <button
                    type="button"
                    aria-label="إغلاق التقويم"
                    className="grid min-h-[40px] min-w-[40px] place-items-center rounded-xl border border-border-default bg-bg-subtle text-text-secondary transition-colors hover:text-text-primary cursor-pointer"
                  >
                    <X className="size-4" />
                  </button>
                </DialogPrimitive.Close>
              </div>
              <CalendarPanel
                value={value}
                onSelect={handleSelect}
                showExpiryPresets={false}
              />
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>{triggerButton}</PopoverTrigger>
        <PopoverContent align="start" className="w-[18.5rem] p-3.5">
          <CalendarPanel
            value={value}
            onSelect={handleSelect}
            showExpiryPresets={false}
          />
        </PopoverContent>
      </Popover>
      {presetStrip}
    </div>
  );
}
