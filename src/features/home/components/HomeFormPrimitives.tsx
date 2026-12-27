import { useState, type ReactNode } from 'react';
import { Check, Minus, Plus, X } from 'lucide-react';
import { Input } from '../../../components/ui/input';
import { cn } from '../../../lib/utils';
import {
  addCustomUnit,
  getUnitMeta,
  getVisibleUnits,
  useHomePreferences,
} from '../homePreferences';

function parseDecimalDraft(raw: string): number | null {
  const normalized = raw
    .trim()
    .replace(/[٠-٩]/g, ch => String(ch.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, ch => String(ch.charCodeAt(0) - 1776))
    .replace(/[٫,]/g, '.');
  if (!normalized) return null;
  const num = Number(normalized);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function formatPresetNumber(val: number): string {
  if (val === 0.25) return '¼';
  if (val === 0.5) return '½';
  if (val === 0.75) return '¾';
  return String(val);
}

export function formatDurationLabel(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '';
  if (minutes < 60) return `${minutes} د`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (m === 0) return `${h} س`;
  return `${h} س ${m} د`;
}

/* =========================================================================
   1. HomeFieldLabel
   ========================================================================= */

export function HomeFieldLabel({
  children,
  icon,
  required,
  hint,
  className,
}: {
  children: ReactNode;
  icon?: ReactNode;
  required?: boolean;
  hint?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-2', className)}>
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-text-secondary">
        {icon && <span className="inline-flex shrink-0 text-space-text [&_svg]:size-3.5">{icon}</span>}
        <span>{children}</span>
        {required && (
          <>
            <span className="font-bold text-danger-base" aria-hidden="true">*</span>
            <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger-text">
              مطلوب
            </span>
          </>
        )}
      </span>
      {hint && <span className="text-[11px] font-medium text-text-muted">{hint}</span>}
    </div>
  );
}

/* =========================================================================
   2. CreatableChipPicker (Single or Multiple, + Inline Add)
   ========================================================================= */

export interface ChipPickerOption {
  value: string;
  label: string;
  icon?: ReactNode;
  activeClass?: string;
}

export function CreatableChipPicker({
  options,
  value,
  onChange,
  multiple = false,
  onCreateNew,
  createLabel = 'إضافة جديد',
  createPlaceholder = 'اكتب الاسم الجديد…',
  className,
  chipClassName,
  emptyLabel,
}: {
  options: ChipPickerOption[];
  value: string | string[];
  onChange: (next: string | string[]) => void;
  multiple?: boolean;
  onCreateNew?: (label: string) => string | null | void;
  createLabel?: string;
  createPlaceholder?: string;
  className?: string;
  chipClassName?: string;
  emptyLabel?: string;
}) {
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState('');

  const selectedSet = new Set(Array.isArray(value) ? value : value ? [value] : []);

  const handleToggle = (optVal: string) => {
    if (multiple) {
      const current = Array.isArray(value) ? value : value ? [value] : [];
      const exists = current.includes(optVal);
      onChange(exists ? current.filter(v => v !== optVal) : [...current, optVal]);
    } else {
      onChange(optVal);
    }
  };

  const handleCreate = () => {
    const trimmed = draft.trim();
    if (!trimmed || !onCreateNew) return;
    const createdValue = onCreateNew(trimmed);
    setDraft('');
    setCreating(false);
    if (typeof createdValue === 'string' && createdValue) {
      if (multiple) {
        const current = Array.isArray(value) ? value : value ? [value] : [];
        if (!current.includes(createdValue)) onChange([...current, createdValue]);
      } else {
        onChange(createdValue);
      }
    }
  };

  return (
    <div className={cn('flex flex-col gap-2', className)} data-vaul-no-drag>
      <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5 sm:flex-wrap sm:overflow-visible">
        {emptyLabel && !multiple && (
          <button
            type="button"
            aria-pressed={selectedSet.size === 0}
            onClick={() => onChange('')}
            className={cn(
              'snap-start shrink-0 inline-flex min-h-8.5 items-center rounded-full border px-3 text-xs font-semibold transition-all active:scale-[0.97] cursor-pointer',
              selectedSet.size === 0
                ? 'border-space-border bg-space-soft text-space-text'
                : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary',
              chipClassName
            )}
          >
            {emptyLabel}
          </button>
        )}

        {options.map(opt => {
          const active = selectedSet.has(opt.value);
          return (
            <button
              key={opt.value}
              type="button"
              aria-pressed={active}
              onClick={() => handleToggle(opt.value)}
              className={cn(
                'snap-start shrink-0 inline-flex min-h-8.5 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-all active:scale-[0.97] cursor-pointer whitespace-nowrap',
                active
                  ? (opt.activeClass ?? 'border-space-border bg-space-soft text-space-text')
                  : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary',
                chipClassName
              )}
            >
              {opt.icon && <span className="inline-flex shrink-0 items-center [&_svg]:size-3.5">{opt.icon}</span>}
              <span>{opt.label}</span>
            </button>
          );
        })}

        {onCreateNew && !creating && (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className={cn(
              'snap-start shrink-0 inline-flex min-h-8.5 items-center gap-1 rounded-full border border-dashed border-border-strong bg-transparent px-3 text-xs font-semibold text-text-muted transition-colors hover:border-space-border hover:text-space-text cursor-pointer whitespace-nowrap',
              chipClassName
            )}
          >
            <Plus className="size-3.5 shrink-0" />
            <span>{createLabel}</span>
          </button>
        )}
      </div>

      {onCreateNew && creating && (
        <div
          className="flex items-center gap-2 rounded-xl border border-space-border bg-bg-surface p-1.5"
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleCreate();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setCreating(false);
              setDraft('');
            }
          }}
        >
          <Input
            autoFocus
            value={draft}
            onChange={e => setDraft(e.target.value)}
            placeholder={createPlaceholder}
            className="h-9 flex-1 border-0 bg-transparent shadow-none focus-visible:ring-0"
            maxLength={48}
          />
          <button
            type="button"
            disabled={!draft.trim()}
            onClick={handleCreate}
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-space-primary px-3 text-xs font-bold text-space-primary-fg transition-opacity hover:opacity-90 disabled:opacity-40 cursor-pointer"
          >
            <Check className="size-3.5" />
            <span>إضافة</span>
          </button>
          <button
            type="button"
            aria-label="إلغاء"
            onClick={() => {
              setCreating(false);
              setDraft('');
            }}
            className="grid size-9 shrink-0 place-items-center rounded-lg text-text-muted hover:bg-bg-subtle hover:text-text-primary cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}

/* =========================================================================
   3. QuantityUnitField (Hero Hybrid Stepper + Dynamic Presets + Units)
   ========================================================================= */

export function QuantityUnitField({
  quantity,
  unit,
  onQuantityChange,
  onUnitChange,
  label = 'الكمية والوحدة',
  required = false,
  allowEmpty = true,
  emptyLabel = 'غير معروف',
  placeholder = 'الكمية',
  showUnitStrip = true,
}: {
  quantity: string;
  unit: string;
  onQuantityChange: (next: string) => void;
  onUnitChange: (next: string) => void;
  label?: string;
  required?: boolean;
  allowEmpty?: boolean;
  emptyLabel?: string;
  placeholder?: string;
  showUnitStrip?: boolean;
}) {
  const prefs = useHomePreferences();
  const visibleUnits = getVisibleUnits(prefs);
  const { step, presets } = getUnitMeta(unit, prefs);
  const numericVal = parseDecimalDraft(quantity);

  const adjust = (delta: -1 | 1, doubled = false) => {
    const activeStep = doubled ? step * 2 : step;
    const base = numericVal ?? 0;
    const next = Math.max(0, round3(base + delta * activeStep));
    onQuantityChange(String(next));
  };

  const unitOptions: ChipPickerOption[] = visibleUnits.map(u => ({
    value: u.label,
    label: u.label,
  }));
  // Ensure a custom unit already typed/stored on the item remains selectable
  if (unit.trim() && !unitOptions.some(o => o.value === unit.trim())) {
    unitOptions.unshift({ value: unit.trim(), label: unit.trim() });
  }

  return (
    <div className="flex flex-col gap-2.5" data-vaul-no-drag>
      {label && (
        <HomeFieldLabel
          required={required}
          hint={
            unit.trim() ? (
              <span className="tabular-nums">خطوة ±{step} {unit.trim()}</span>
            ) : undefined
          }
        >
          {label}
        </HomeFieldLabel>
      )}

      {/* Hybrid Stepper Capsule */}
      <div className="flex h-11 items-center gap-1.5 rounded-xl border border-border-default bg-bg-surface px-1.5 transition-colors focus-within:border-space-primary focus-within:ring-2 focus-within:ring-space-primary/15">
        <button
          type="button"
          onClick={() => adjust(-1)}
          disabled={numericVal !== null && numericVal <= 0}
          aria-label="إنقاص الكمية"
          className="grid size-8 shrink-0 place-items-center rounded-lg bg-rose-500/12 text-rose-600 transition-all hover:bg-rose-500/20 active:scale-90 disabled:pointer-events-none disabled:opacity-35 dark:text-rose-400 cursor-pointer"
        >
          <Minus className="size-4" strokeWidth={2.4} />
        </button>

        <input
          type="text"
          inputMode="decimal"
          value={quantity}
          onChange={e => onQuantityChange(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              adjust(1, e.shiftKey);
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              adjust(-1, e.shiftKey);
            }
          }}
          placeholder={placeholder}
          aria-label={label || 'الكمية'}
          className="input-bare min-w-0 flex-1 bg-transparent text-center text-sm font-bold tabular-nums text-text-primary placeholder:text-xs placeholder:font-medium placeholder:text-text-muted"
        />

        {unit.trim() && (
          <span className="hidden shrink-0 rounded-lg bg-space-soft px-2.5 py-1 text-[11px] font-bold text-space-text sm:inline-flex">
            {unit.trim()}
          </span>
        )}

        <button
          type="button"
          onClick={() => adjust(1)}
          aria-label="زيادة الكمية"
          className="grid size-8 shrink-0 place-items-center rounded-lg bg-emerald-500/14 text-emerald-700 transition-all hover:bg-emerald-500/22 active:scale-90 dark:text-emerald-400 cursor-pointer"
        >
          <Plus className="size-4" strokeWidth={2.4} />
        </button>
      </div>

      {/* Dynamic 1-Tap Quantity Presets */}
      <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5 sm:flex-wrap sm:overflow-visible">
        {allowEmpty && (
          <button
            type="button"
            onClick={() => onQuantityChange('')}
            className={cn(
              'snap-start shrink-0 rounded-full border px-3 min-h-8 text-xs font-semibold transition-colors cursor-pointer',
              !quantity.trim()
                ? 'border-space-border bg-space-soft text-space-text'
                : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary'
            )}
          >
            {emptyLabel}
          </button>
        )}
        {presets.map(val => {
          const active = numericVal === val;
          return (
            <button
              key={val}
              type="button"
              onClick={() => onQuantityChange(String(val))}
              className={cn(
                'snap-start shrink-0 rounded-full border px-3 min-h-8 text-xs font-bold tabular-nums transition-all active:scale-95 cursor-pointer',
                active
                  ? 'border-space-border bg-space-soft text-space-text'
                  : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary'
              )}
            >
              {formatPresetNumber(val)}
            </button>
          );
        })}
      </div>

      {/* Creatable Unit Chips Strip */}
      {showUnitStrip && (
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-bold text-text-muted">الوحدة</span>
          <CreatableChipPicker
            options={unitOptions}
            value={unit.trim()}
            onChange={next => {
              if (typeof next === 'string') onUnitChange(next);
            }}
            onCreateNew={rawLabel => {
              const created = addCustomUnit(rawLabel, 1);
              return created?.label ?? rawLabel;
            }}
            createLabel="وحدة جديدة"
            createPlaceholder="مثال: ربطة، طبق، دستة…"
          />
        </div>
      )}
    </div>
  );
}

/* =========================================================================
   4. StepperPresetField (Par Level, Low Threshold, Servings)
   ========================================================================= */

export function StepperPresetField({
  label,
  value,
  onChange,
  presets,
  step = 1,
  min = 0,
  max = 100000,
  allowEmpty = true,
  emptyLabel = 'بدون',
  unitSuffix,
  extraChip,
  placeholder = 'رقم…',
  hint,
}: {
  label: string;
  value: number | null;
  onChange: (next: number | null) => void;
  presets: readonly number[];
  step?: number;
  min?: number;
  max?: number;
  allowEmpty?: boolean;
  emptyLabel?: string;
  unitSuffix?: string;
  extraChip?: { label: string; value: number };
  placeholder?: string;
  hint?: ReactNode;
}) {
  const adjust = (delta: -1 | 1) => {
    const base = value ?? 0;
    const next = Math.min(max, Math.max(min, round3(base + delta * step)));
    onChange(next);
  };

  return (
    <div className="flex flex-col gap-2" data-vaul-no-drag>
      <HomeFieldLabel hint={hint}>
        {label}
        {unitSuffix ? <span className="ms-1 font-medium text-text-muted">({unitSuffix})</span> : null}
      </HomeFieldLabel>

      <div className="flex h-11 items-center gap-1.5 rounded-xl border border-border-default bg-bg-surface px-1.5 transition-colors focus-within:border-space-primary focus-within:ring-2 focus-within:ring-space-primary/15">
        <button
          type="button"
          onClick={() => adjust(-1)}
          disabled={value !== null && value <= min}
          aria-label={`إنقاص ${label}`}
          className="grid size-8 shrink-0 place-items-center rounded-lg bg-rose-500/12 text-rose-600 transition-all hover:bg-rose-500/20 active:scale-90 disabled:pointer-events-none disabled:opacity-35 dark:text-rose-400 cursor-pointer"
        >
          <Minus className="size-3.5" strokeWidth={2.4} />
        </button>

        <input
          type="text"
          inputMode="decimal"
          value={value ?? ''}
          onChange={e => {
            const raw = e.target.value;
            if (!raw.trim()) {
              onChange(null);
              return;
            }
            const parsed = parseDecimalDraft(raw);
            if (parsed !== null && parsed <= max) onChange(parsed);
          }}
          onKeyDown={e => {
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              adjust(1);
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              adjust(-1);
            }
          }}
          placeholder={placeholder}
          aria-label={label}
          className="input-bare min-w-0 flex-1 bg-transparent text-center text-sm font-bold tabular-nums text-text-primary placeholder:text-xs placeholder:font-medium placeholder:text-text-muted"
        />

        <button
          type="button"
          onClick={() => adjust(1)}
          aria-label={`زيادة ${label}`}
          className="grid size-8 shrink-0 place-items-center rounded-lg bg-emerald-500/14 text-emerald-700 transition-all hover:bg-emerald-500/22 active:scale-90 dark:text-emerald-400 cursor-pointer"
        >
          <Plus className="size-3.5" strokeWidth={2.4} />
        </button>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5 sm:flex-wrap sm:overflow-visible">
        {allowEmpty && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className={cn(
              'snap-start shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold transition-colors cursor-pointer',
              value === null
                ? 'border-space-border bg-space-soft text-space-text'
                : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary'
            )}
          >
            {emptyLabel}
          </button>
        )}
        {extraChip && (
          <button
            type="button"
            onClick={() => onChange(extraChip.value)}
            className={cn(
              'snap-start shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold tabular-nums transition-colors cursor-pointer',
              value === extraChip.value
                ? 'border-space-border bg-space-soft text-space-text'
                : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary'
            )}
          >
            {extraChip.label}
          </button>
        )}
        {presets.map(val => {
          const active = value === val;
          return (
            <button
              key={val}
              type="button"
              onClick={() => onChange(val)}
              className={cn(
                'snap-start shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold tabular-nums transition-colors cursor-pointer',
                active
                  ? 'border-space-border bg-space-soft text-space-text'
                  : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary'
              )}
            >
              {formatPresetNumber(val)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* =========================================================================
   5. DurationPickerField (Recipes & Tasks)
   ========================================================================= */

const TASK_DURATION_PRESETS = [5, 15, 30, 45, 60] as const;
const RECIPE_DURATION_PRESETS = [15, 30, 45, 60, 90, 120] as const;

export function DurationPickerField({
  label = 'المدة',
  value,
  onChange,
  variant = 'recipe',
  allowEmpty = true,
  icon,
}: {
  label?: string;
  value: number | null;
  onChange: (next: number | null) => void;
  variant?: 'recipe' | 'task';
  allowEmpty?: boolean;
  icon?: ReactNode;
}) {
  const presets = variant === 'task' ? TASK_DURATION_PRESETS : RECIPE_DURATION_PRESETS;
  const formatted = value ? formatDurationLabel(value) : '';

  const adjust = (delta: -5 | 5) => {
    const base = value ?? 0;
    const next = Math.min(1440, Math.max(5, base + delta));
    onChange(next);
  };

  return (
    <div className="flex flex-col gap-2" data-vaul-no-drag>
      <HomeFieldLabel icon={icon} hint={formatted || undefined}>
        {label}
      </HomeFieldLabel>

      <div className="flex h-11 items-center gap-1.5 rounded-xl border border-border-default bg-bg-surface px-1.5 transition-colors focus-within:border-space-primary focus-within:ring-2 focus-within:ring-space-primary/15">
        <button
          type="button"
          onClick={() => adjust(-5)}
          disabled={value !== null && value <= 5}
          aria-label="إنقاص 5 دقائق"
          className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg bg-rose-500/12 px-2.5 text-xs font-bold tabular-nums text-rose-600 transition-all hover:bg-rose-500/20 active:scale-95 disabled:opacity-35 dark:text-rose-400 cursor-pointer"
        >
          −5
        </button>

        <input
          type="text"
          inputMode="numeric"
          value={value ?? ''}
          onChange={e => {
            const raw = e.target.value;
            if (!raw.trim()) {
              onChange(null);
              return;
            }
            const parsed = parseDecimalDraft(raw);
            if (parsed !== null && parsed <= 1440) {
              const intVal = Math.round(parsed);
              onChange(intVal >= 1 ? intVal : null);
            }
          }}
          placeholder="دقيقة…"
          aria-label={label}
          className="input-bare min-w-0 flex-1 bg-transparent text-center text-sm font-bold tabular-nums text-text-primary placeholder:text-xs placeholder:font-medium placeholder:text-text-muted"
        />

        <button
          type="button"
          onClick={() => adjust(5)}
          aria-label="زيادة 5 دقائق"
          className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/14 px-2.5 text-xs font-bold tabular-nums text-emerald-700 transition-all hover:bg-emerald-500/22 active:scale-95 dark:text-emerald-400 cursor-pointer"
        >
          +5
        </button>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5 sm:flex-wrap sm:overflow-visible">
        {allowEmpty && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className={cn(
              'snap-start shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer',
              value === null
                ? 'border-space-border bg-space-soft text-space-text'
                : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary'
            )}
          >
            بدون
          </button>
        )}
        {presets.map(mins => {
          const active = value === mins;
          return (
            <button
              key={mins}
              type="button"
              onClick={() => onChange(mins)}
              className={cn(
                'snap-start shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold tabular-nums transition-colors cursor-pointer whitespace-nowrap',
                active
                  ? 'border-space-border bg-space-soft text-space-text'
                  : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary'
              )}
            >
              {formatDurationLabel(mins)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* =========================================================================
   6. CurrencyField (Price / Cost)
   ========================================================================= */

const DEFAULT_PRICE_PRESETS = [25, 50, 100, 150, 200, 300] as const;

export function CurrencyField({
  label,
  value,
  onChange,
  presets = DEFAULT_PRICE_PRESETS,
  placeholder = 'مثال: 85',
  helperText,
  allowEmpty = true,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  presets?: readonly number[];
  placeholder?: string;
  helperText?: ReactNode;
  allowEmpty?: boolean;
}) {
  const prefs = useHomePreferences();
  const currency = prefs.smartDefaults.currency;
  const numericVal = parseDecimalDraft(value);

  return (
    <div className="flex flex-col gap-2" data-vaul-no-drag>
      <HomeFieldLabel hint={helperText}>
        {label} <span className="font-medium text-text-muted">({currency})</span>
      </HomeFieldLabel>

      <div className="relative flex items-center">
        <Input
          inputMode="decimal"
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder={placeholder}
          aria-label={label}
          className="h-11 pe-14 font-bold tabular-nums"
        />
        <span className="pointer-events-none absolute end-3 rounded-md bg-bg-subtle px-2 py-0.5 text-[11px] font-bold text-text-muted">
          {currency}
        </span>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5 sm:flex-wrap sm:overflow-visible">
        {allowEmpty && (
          <button
            type="button"
            onClick={() => onChange('')}
            className={cn(
              'snap-start shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer',
              !value.trim()
                ? 'border-space-border bg-space-soft text-space-text'
                : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary'
            )}
          >
            بدون
          </button>
        )}
        {presets.map(val => {
          const active = numericVal === val;
          return (
            <button
              key={val}
              type="button"
              onClick={() => onChange(String(val))}
              className={cn(
                'snap-start shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold tabular-nums transition-colors cursor-pointer',
                active
                  ? 'border-space-border bg-space-soft text-space-text'
                  : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary'
              )}
            >
              {val}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* =========================================================================
   7. HomeSegmentedControl (2-4 Exclusive Choices)
   ========================================================================= */

export type SegmentedTone = 'primary' | 'danger' | 'warning' | 'success' | 'info';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
  tone?: SegmentedTone;
}

const ACTIVE_TONE_CLASSES: Record<SegmentedTone, string> = {
  primary: 'border-space-border bg-space-soft text-space-text',
  danger: 'border-danger-border bg-danger-soft text-danger-text',
  warning: 'border-warning-border bg-warning-soft text-warning-text',
  success: 'border-success-border bg-success-soft text-success-text',
  info: 'border-info-border bg-info-soft text-info-text',
};

export function HomeSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  label?: string;
  className?: string;
}) {
  const colsClass =
    options.length === 2
      ? 'grid-cols-2'
      : options.length === 3
        ? 'grid-cols-3'
        : options.length === 4
          ? 'grid-cols-4'
          : 'grid-cols-2 sm:grid-cols-3';

  return (
    <div className={cn('flex flex-col gap-1.5', className)} data-vaul-no-drag>
      {label && <span className="text-xs font-bold text-text-secondary">{label}</span>}
      <div
        role="radiogroup"
        aria-label={label}
        className={cn(
          'grid gap-1 rounded-xl border border-border-default bg-bg-subtle p-1',
          colsClass
        )}
      >
        {options.map(opt => {
          const active = value === opt.value;
          const tone = opt.tone ?? 'primary';
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(opt.value)}
              className={cn(
                'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-bold whitespace-nowrap transition-all active:scale-[0.98] cursor-pointer',
                active
                  ? ACTIVE_TONE_CLASSES[tone]
                  : 'border-transparent text-text-muted hover:text-text-primary'
              )}
            >
              {opt.icon && <span className="inline-flex shrink-0 [&_svg]:size-3.5">{opt.icon}</span>}
              <span className="truncate">{opt.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* =========================================================================
   8. HomeTogglePill & HomeToggleCard (Tactile Boolean Switches)
   ========================================================================= */

export function HomeTogglePill({
  checked,
  onChange,
  label,
  icon,
  tone = 'primary',
  className,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  icon?: ReactNode;
  tone?: SegmentedTone;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border px-3 text-xs font-bold transition-all active:scale-[0.98] cursor-pointer',
        checked
          ? ACTIVE_TONE_CLASSES[tone]
          : 'border-border-default bg-bg-surface text-text-muted hover:text-text-primary',
        className
      )}
    >
      {icon && <span className="inline-flex shrink-0 [&_svg]:size-3.5">{icon}</span>}
      <span className="truncate">{label}</span>
    </button>
  );
}

export function HomeToggleCard({
  checked,
  onChange,
  label,
  description,
  icon,
  className,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        'flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-start transition-all active:scale-[0.99] cursor-pointer',
        checked
          ? 'border-space-border bg-space-soft/60 text-text-primary'
          : 'border-border-default bg-bg-surface text-text-primary hover:border-border-strong',
        className
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {icon && (
          <span
            className={cn(
              'grid size-8 shrink-0 place-items-center rounded-lg [&_svg]:size-4',
              checked ? 'bg-space-soft text-space-text' : 'bg-bg-subtle text-text-muted'
            )}
          >
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <div className="truncate text-xs font-bold text-text-primary">{label}</div>
          {description && (
            <div className="mt-0.5 truncate text-[11px] font-medium text-text-muted">
              {description}
            </div>
          )}
        </div>
      </div>

      <span
        aria-hidden="true"
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors',
          checked
            ? 'border-space-primary bg-space-primary'
            : 'border-border-strong bg-bg-subtle'
        )}
      >
        <span
          className={cn(
            'inline-block size-4.5 rounded-full bg-white shadow-xs transition-transform',
            checked ? '-translate-x-5.5' : '-translate-x-0.5'
          )}
        />
      </span>
    </button>
  );
}

/* =========================================================================
   9. SmartTimeField (Quick Time Chips + Time Input)
   ========================================================================= */

const QUICK_TIMES = [
  { value: '08:00', label: '8:00 ص' },
  { value: '12:00', label: '12:00 ظ' },
  { value: '17:00', label: '5:00 م' },
  { value: '20:00', label: '8:00 م' },
  { value: '22:30', label: '10:30 م' },
] as const;

export function SmartTimeField({
  label = 'وقت التذكير',
  value,
  onChange,
  icon,
}: {
  label?: string;
  value: string;
  onChange: (next: string) => void;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2" data-vaul-no-drag>
      <HomeFieldLabel icon={icon}>{label}</HomeFieldLabel>
      <Input
        type="time"
        value={value}
        onChange={e => onChange(e.target.value)}
        aria-label={label}
        className="h-11 font-bold tabular-nums"
      />
      <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5 sm:flex-wrap sm:overflow-visible">
        <button
          type="button"
          onClick={() => onChange('')}
          className={cn(
            'snap-start shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer',
            !value
              ? 'border-space-border bg-space-soft text-space-text'
              : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary'
          )}
        >
          بدون
        </button>
        {QUICK_TIMES.map(t => {
          const active = value === t.value;
          return (
            <button
              key={t.value}
              type="button"
              onClick={() => onChange(t.value)}
              className={cn(
                'snap-start shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold tabular-nums transition-colors cursor-pointer whitespace-nowrap',
                active
                  ? 'border-space-border bg-space-soft text-space-text'
                  : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary'
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* =========================================================================
   10. HomeOptionalSection & HomeSectionLauncher (Progressive Modular Composer)
   ========================================================================= */

export interface HomeSectionLauncherItem {
  key: string;
  label: string;
  icon?: ReactNode;
  onOpen: () => void;
}

export function HomeOptionalSection({
  title,
  icon,
  badge,
  hint,
  canHide = false,
  onHide,
  children,
  className,
}: {
  title: string;
  icon?: ReactNode;
  badge?: ReactNode;
  hint?: string;
  canHide?: boolean;
  onHide?: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex shrink-0 flex-col gap-3 rounded-2xl border border-border-default bg-bg-subtle/45 p-3.5',
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex min-w-0 flex-wrap items-center gap-1.5 text-xs font-bold text-text-primary">
          {icon && (
            <span className="inline-flex shrink-0 text-space-text [&_svg]:size-3.5">
              {icon}
            </span>
          )}
          <span>{title}</span>
          {badge !== undefined && badge !== null && badge !== '' && (
            <span className="rounded-full bg-space-soft px-2 py-0.5 text-[10px] font-bold text-space-text tabular-nums">
              {badge}
            </span>
          )}
          {hint && (
            <small className="text-[11px] font-normal text-text-muted">{hint}</small>
          )}
        </span>
        {canHide && onHide && (
          <button
            type="button"
            aria-label={`إخفاء ${title}`}
            onClick={onHide}
            className="grid size-7 shrink-0 place-items-center rounded-lg text-text-muted transition-colors hover:bg-bg-surface hover:text-text-primary cursor-pointer"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

export function HomeSectionLauncher({
  title = 'إضافة تفاصيل:',
  items,
  className,
}: {
  title?: string;
  items: HomeSectionLauncherItem[];
  className?: string;
}) {
  if (items.length === 0) return null;
  return (
    <div
      className={cn(
        'flex shrink-0 flex-col gap-2 rounded-2xl border border-dashed border-border-strong/70 bg-bg-subtle/25 p-3',
        className
      )}
    >
      <span className="text-[11px] font-bold text-text-muted">{title}</span>
      <div className="flex flex-wrap items-center gap-2">
        {items.map(item => (
          <button
            key={item.key}
            type="button"
            onClick={item.onOpen}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-dashed border-border-strong bg-bg-surface px-3 text-xs font-bold text-text-secondary transition-all hover:border-space-border hover:bg-space-soft/50 hover:text-space-text active:scale-[0.97] cursor-pointer"
          >
            <Plus className="size-3.5 shrink-0 text-space-text" />
            <span>{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
