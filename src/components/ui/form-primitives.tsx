import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { motion } from 'framer-motion';
import { Check, ChevronDown, ChevronLeft, Plus, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from './popover';
import { useBackClose } from '../../hooks/useBackClose';
import { useIsMobile } from '../../hooks/useIsMobile';
import {
  blurActiveElement,
  scrollFocusedFieldIntoView,
  useVisualViewport,
} from '../../hooks/useVisualViewport';
import { cn } from '../../lib/utils';

/* =========================================================================
   1. useFormFocusSection (ClickUp-style Sub-Sheet State)
   ========================================================================= */

export function useFormFocusSection<T extends string>(initial: T | null = null) {
  const [activeSection, setActiveSection] = useState<T | null>(initial);
  return {
    activeSection,
    openSection: (section: T) => setActiveSection(section),
    closeSection: () => {
      blurActiveElement();
      setActiveSection(null);
    },
    isOpen: (section: T) => activeSection === section,
  };
}

/* =========================================================================
   2. FormSummaryPill
   ========================================================================= */

const SUMMARY_TONE_CLASSES = {
  neutral: 'border-border-default bg-bg-surface text-text-secondary',
  primary: 'border-space-border bg-space-soft text-space-text',
  warning: 'border-warning-border bg-warning-soft text-warning-text',
  danger: 'border-danger-border bg-danger-soft text-danger-text',
  success: 'border-success-border bg-success-soft text-success-text',
} as const;

export function FormSummaryPill({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode;
  tone?: keyof typeof SUMMARY_TONE_CLASSES;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold leading-tight',
        SUMMARY_TONE_CLASSES[tone],
        className
      )}
    >
      <span className="truncate">{children}</span>
    </span>
  );
}

/* =========================================================================
   3. FormSectionLauncher (Dashed "+" pills for optional closed sections)
   ========================================================================= */

export interface SectionLauncherItem {
  key: string;
  label: string;
  icon?: ReactNode;
  onClick: () => void;
}

export function FormSectionLauncher({
  items,
  className,
}: {
  items: SectionLauncherItem[];
  className?: string;
}) {
  if (items.length === 0) return null;
  return (
    <div className={cn('flex flex-wrap items-center gap-1.5 shrink-0', className)}>
      {items.map((item) => (
        <motion.button
          key={item.key}
          type="button"
          whileTap={{ scale: 0.96 }}
          onClick={item.onClick}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-dashed border-border-strong bg-transparent px-3 text-xs font-bold text-text-muted transition-colors hover:border-space-border hover:bg-space-soft/40 hover:text-space-text cursor-pointer"
        >
          <Plus className="size-3.5 shrink-0" />
          {item.icon && <span className="inline-flex shrink-0 [&_svg]:size-3.5">{item.icon}</span>}
          <span>{item.label}</span>
        </motion.button>
      ))}
    </div>
  );
}

/* =========================================================================
   4. FormFocusSection (Collapsed Summary Row + Focused Sub-Sheet)
   ========================================================================= */

export function FormFocusSection({
  title,
  icon,
  open,
  onOpen,
  onDone,
  onClear,
  summary,
  emptySummary = 'غير محدد',
  hint,
  badge,
  isEmptyOptional = false,
  desktopMaxWidth,
  children,
}: {
  title: string;
  icon?: ReactNode;
  open: boolean;
  onOpen: () => void;
  onDone: () => void;
  onClear?: () => void;
  summary?: ReactNode;
  emptySummary?: string;
  hint?: string;
  badge?: string | number | null;
  isEmptyOptional?: boolean;
  desktopMaxWidth?: string;
  children: ReactNode;
}) {
  const isMobile = useIsMobile();
  const bodyRef = useRef<HTMLDivElement>(null);
  const { keyboardInset, viewportHeight, isKeyboardOpen } = useVisualViewport(open && isMobile);

  const handleDone = () => {
    blurActiveElement();
    onDone();
  };

  useBackClose(open, handleDone);

  useEffect(() => {
    if (!open || !isMobile || viewportHeight === null) return;
    const timer = window.setTimeout(() => scrollFocusedFieldIntoView(bodyRef.current, 'auto'), 120);
    return () => window.clearTimeout(timer);
  }, [open, isMobile, viewportHeight]);

  const showRow = !(isEmptyOptional && open);

  return (
    <>
      {showRow && (
        <button
          type="button"
          onClick={onOpen}
          className="flex min-h-12 w-full shrink-0 items-center justify-between gap-2.5 rounded-2xl border border-border-default bg-bg-subtle/60 px-3.5 py-2.5 text-start transition-colors hover:border-space-border hover:bg-bg-subtle cursor-pointer"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            {icon && (
              <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-space-soft text-space-text [&_svg]:size-4">
                {icon}
              </span>
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="flex items-center gap-1.5 text-xs font-extrabold text-text-primary">
                <span className="truncate">{title}</span>
                {badge !== undefined && badge !== null && badge !== '' && (
                  <span className="rounded-full bg-space-soft px-2 py-0.5 text-[10px] font-bold text-space-text tabular-nums">
                    {badge}
                  </span>
                )}
              </span>
              <div className="flex flex-wrap items-center gap-1">
                {summary ?? (
                  <span className="text-[11px] font-medium text-text-muted/85">
                    {emptySummary}
                  </span>
                )}
              </div>
            </div>
          </div>
          <ChevronLeft className="size-4 shrink-0 text-text-muted" />
        </button>
      )}

      <DialogPrimitive.Root
        open={open}
        onOpenChange={(next) => {
          if (!next) handleDone();
        }}
      >
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay
            data-vaul-no-drag
            onClick={(e) => e.stopPropagation()}
            className="fixed inset-0 z-[115] pointer-events-auto bg-[var(--bg-overlay)] backdrop-blur-[3px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
          />
          <DialogPrimitive.Content
            dir="rtl"
            data-vaul-no-drag
            aria-describedby={undefined}
            onClick={(e) => e.stopPropagation()}
            style={
              isMobile
                ? {
                    bottom: keyboardInset,
                    maxHeight: viewportHeight ? `${Math.max(220, viewportHeight - 12)}px` : '88dvh',
                  }
                : undefined
            }
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              const body = bodyRef.current;
              if (!body) return;
              const fields = body.querySelectorAll<HTMLElement>(
                'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([disabled]), textarea:not([disabled])'
              );
              if (fields.length === 1) {
                fields[0].focus({ preventScroll: true });
              }
            }}
            className={
              isMobile
                ? cn(
                    'fixed inset-x-0 z-[120] flex w-full pointer-events-auto flex-col overflow-hidden rounded-t-3xl border-t border-border-default bg-bg-surface-elevated text-text-primary shadow-[var(--shadow-elevated)] outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom-6 data-[state=open]:slide-in-from-bottom-6',
                    isKeyboardOpen ? 'pb-2' : 'pb-[max(0.75rem,env(safe-area-inset-bottom))]'
                  )
                : cn(
                    'fixed left-1/2 top-1/2 z-[120] flex max-h-[85dvh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 pointer-events-auto flex-col overflow-hidden rounded-3xl border border-border-default bg-bg-surface-elevated text-text-primary shadow-[var(--shadow-elevated)] outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 duration-200',
                    desktopMaxWidth
                  )
            }
          >
            {isMobile && (
              <div
                aria-hidden="true"
                className="mx-auto mt-2.5 h-1.5 w-11 shrink-0 rounded-full bg-border-strong/70"
              />
            )}

            <div className="relative flex shrink-0 items-center justify-center border-b border-border-default/70 px-12 py-3.5">
              <DialogPrimitive.Title className="inline-flex items-center gap-2 text-[15px] font-extrabold text-text-primary">
                {icon && (
                  <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-space-soft text-space-text [&_svg]:size-3.5">
                    {icon}
                  </span>
                )}
                <span>{title}</span>
                {badge !== undefined && badge !== null && badge !== '' && (
                  <span className="rounded-full bg-space-soft px-2 py-0.5 text-[10px] font-bold text-space-text tabular-nums">
                    {badge}
                  </span>
                )}
              </DialogPrimitive.Title>
              <button
                type="button"
                aria-label={`إغلاق ${title}`}
                onClick={handleDone}
                className="absolute end-3 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-bg-subtle text-text-secondary transition-colors hover:text-text-primary cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            <div
              ref={bodyRef}
              data-vaul-no-drag
              onFocusCapture={() => {
                if (!isMobile || !isKeyboardOpen) return;
                window.requestAnimationFrame(() =>
                  scrollFocusedFieldIntoView(bodyRef.current, 'smooth')
                );
              }}
              className="flex min-h-0 flex-1 touch-pan-y flex-col gap-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5 [&>*]:shrink-0 font-['Tajawal']"
            >
              {hint && <p className="m-0 text-xs font-medium text-text-muted">{hint}</p>}
              {children}
            </div>

            <div className="shrink-0 border-t border-border-default/70 bg-bg-surface-elevated px-4 pt-3 pb-2 sm:px-5 sm:pb-4">
              <div className="flex items-center gap-2">
                {isMobile && isKeyboardOpen && (
                  <button
                    type="button"
                    aria-label="إخفاء لوحة المفاتيح"
                    onClick={blurActiveElement}
                    className="grid size-11 shrink-0 place-items-center rounded-2xl border border-border-default bg-bg-subtle text-text-secondary transition-colors hover:text-text-primary cursor-pointer"
                  >
                    <ChevronDown className="size-4" />
                  </button>
                )}
                {onClear && !isEmptyOptional ? (
                  <div className="grid min-w-0 flex-1 grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={onClear}
                      className="h-11 rounded-2xl border border-border-default bg-bg-subtle text-sm font-bold text-text-primary transition-colors hover:bg-bg-surface cursor-pointer"
                    >
                      مسح
                    </button>
                    <button
                      type="button"
                      onClick={handleDone}
                      className="h-11 rounded-2xl bg-space-primary text-sm font-bold text-space-primary-fg shadow-sm transition-colors hover:bg-space-primary-hover cursor-pointer"
                    >
                      تم
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleDone}
                    className="h-11 min-w-0 flex-1 rounded-2xl bg-space-primary text-sm font-bold text-space-primary-fg shadow-sm transition-colors hover:bg-space-primary-hover cursor-pointer"
                  >
                    تم
                  </button>
                )}
              </div>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
}

/* =========================================================================
   5. FormSelectPicker (Replaces raw <select> — Sheet on Mobile / Popover on Desktop)
   ========================================================================= */

export interface FormSelectOption {
  value: string;
  label: string;
}

export function FormSelectPicker({
  value,
  onChange,
  options,
  placeholder = 'اختر…',
  emptyLabel,
  ariaLabel,
  title = 'اختر خياراً',
  className,
}: {
  value: string;
  onChange: (next: string) => void;
  options: FormSelectOption[];
  placeholder?: string;
  emptyLabel?: string;
  ariaLabel?: string;
  title?: string;
  className?: string;
}) {
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const { keyboardInset, viewportHeight, isKeyboardOpen } = useVisualViewport(open && isMobile);

  const closePicker = () => {
    blurActiveElement();
    setOpen(false);
  };

  useBackClose(open, closePicker);

  const selected = options.find((opt) => opt.value === value);
  const displayText = value ? (selected?.label ?? value) : (emptyLabel ?? placeholder);

  const handleSelect = (nextVal: string) => {
    blurActiveElement();
    onChange(nextVal);
    setOpen(false);
  };

  const pickerBody = (
    <div className="flex flex-wrap gap-1.5 font-['Tajawal']" data-vaul-no-drag>
      {emptyLabel !== undefined && (
        <button
          type="button"
          onClick={() => handleSelect('')}
          className={cn(
            'min-h-9 rounded-full border px-3 text-xs font-bold transition-colors cursor-pointer',
            !value
              ? 'border-space-border bg-space-soft text-space-text'
              : 'border-border-default bg-bg-subtle text-text-secondary hover:text-text-primary'
          )}
        >
          {emptyLabel}
        </button>
      )}
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => handleSelect(opt.value)}
            className={cn(
              'inline-flex min-h-9 items-center gap-1 rounded-full border px-3 text-xs font-bold transition-colors cursor-pointer',
              active
                ? 'border-space-border bg-space-soft text-space-text'
                : 'border-border-default bg-bg-subtle text-text-primary hover:border-space-border/60'
            )}
          >
            {active && <Check className="size-3 shrink-0" />}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );

  const trigger = (
    <button
      type="button"
      aria-label={ariaLabel ?? title}
      onClick={() => isMobile && setOpen(true)}
      className={cn(
        'flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-border-default bg-bg-subtle px-3 text-xs font-bold text-text-primary transition-colors hover:border-space-border focus:outline-none focus:border-space-primary cursor-pointer',
        !value && emptyLabel === undefined && 'text-text-muted',
        className
      )}
    >
      <span className="truncate">{displayText}</span>
      <ChevronDown className="size-4 shrink-0 text-text-muted" />
    </button>
  );

  if (isMobile) {
    return (
      <>
        {trigger}
        <DialogPrimitive.Root open={open} onOpenChange={(next) => (!next ? closePicker() : setOpen(true))}>
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay
              data-vaul-no-drag
              onClick={(e) => e.stopPropagation()}
              className="fixed inset-0 z-[125] pointer-events-auto bg-[var(--bg-overlay)] backdrop-blur-[2px]"
            />
            <DialogPrimitive.Content
              dir="rtl"
              data-vaul-no-drag
              aria-describedby={undefined}
              onClick={(e) => e.stopPropagation()}
              style={{
                bottom: keyboardInset,
                maxHeight: viewportHeight ? `${Math.max(200, viewportHeight - 16)}px` : '72dvh',
              }}
              className={cn(
                'fixed inset-x-0 z-[130] flex flex-col overflow-hidden rounded-t-3xl border-t border-border-default bg-bg-surface-elevated text-text-primary shadow-[var(--shadow-elevated)] outline-none',
                isKeyboardOpen ? 'pb-3' : 'pb-[max(1rem,env(safe-area-inset-bottom))]'
              )}
            >
              <div
                aria-hidden="true"
                className="mx-auto mt-2.5 h-1.5 w-11 shrink-0 rounded-full bg-border-strong/70"
              />
              <div className="relative flex shrink-0 items-center justify-center border-b border-border-default/70 px-12 py-3">
                <DialogPrimitive.Title className="text-sm font-extrabold text-text-primary font-['Tajawal']">
                  {title}
                </DialogPrimitive.Title>
                <button
                  type="button"
                  aria-label="إغلاق"
                  onClick={closePicker}
                  className="absolute end-3 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-bg-subtle text-text-secondary cursor-pointer"
                >
                  <X className="size-4" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
                {pickerBody}
              </div>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-3 font-['Tajawal']">
        {pickerBody}
      </PopoverContent>
    </Popover>
  );
}

/* =========================================================================
   6. FormSegmentedControl
   ========================================================================= */

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
  activeClass?: string;
}

export function FormSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  columns,
  className,
}: {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  columns?: 2 | 3 | 4;
  className?: string;
}) {
  const gridCols =
    columns === 2
      ? 'grid-cols-2'
      : columns === 3
        ? 'grid-cols-3'
        : columns === 4
          ? 'grid-cols-4'
          : 'flex flex-wrap';

  return (
    <div className={cn('grid gap-2 shrink-0', gridCols, className)}>
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <motion.button
            key={opt.value}
            type="button"
            whileTap={{ scale: 0.97 }}
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              'min-h-10 rounded-xl border px-3 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
              active
                ? (opt.activeClass ?? 'border-space-border bg-space-soft text-space-text shadow-xs')
                : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary'
            )}
          >
            {opt.icon && <span className="inline-flex shrink-0 [&_svg]:size-3.5">{opt.icon}</span>}
            <span className="truncate">{opt.label}</span>
          </motion.button>
        );
      })}
    </div>
  );
}
