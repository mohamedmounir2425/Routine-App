import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Clock, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { cn } from '../../../lib/utils';
import { useWorkPopoverDismiss } from './useWorkPopoverDismiss';
import { buildDurationSuggestions, formatDurationLabel } from './workDuration';

export interface WorkDurationPickerProps {
  value?: number;
  onChange: (minutes: number | undefined) => void;
  dir?: 'ltr' | 'rtl';
  disabled?: boolean;
  compact?: boolean;
  variant?: 'borderless' | 'bordered';
  placeholder?: string;
  align?: 'start' | 'center' | 'end';
  className?: string;
  ariaLabel?: string;
}

export const WorkDurationPicker: React.FC<WorkDurationPickerProps> = ({
  value,
  onChange,
  dir = 'ltr',
  disabled = false,
  compact = false,
  variant = 'borderless',
  placeholder,
  align = 'start',
  className,
  ariaLabel,
}) => {
  const isMobile = useIsMobile();
  const isRtl = dir === 'rtl';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useWorkPopoverDismiss(open && !isMobile, () => setOpen(false), [triggerRef, contentRef]);

  const suggestions = useMemo(() => buildDurationSuggestions(query, dir), [query, dir]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>('[aria-selected="true"]');
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  const handleOpenChange = (next: boolean) => {
    if (disabled) return;
    setOpen(next);
    if (next) {
      setQuery('');
      setActiveIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  };

  const commitMinutes = (minutes: number | undefined) => {
    onChange(minutes && minutes > 0 ? Math.round(minutes) : undefined);
    setOpen(false);
    setQuery('');
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && suggestions.length > 0) {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
      return;
    }
    if (e.key === 'ArrowUp' && suggestions.length > 0) {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
      return;
    }
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!query.trim()) {
        setOpen(false);
        return;
      }
      const chosen = suggestions[activeIndex] ?? suggestions[0];
      if (chosen) commitMinutes(chosen.minutes);
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  };

  const displayText =
    value && value > 0
      ? formatDurationLabel(value)
      : placeholder ?? (compact ? '—' : isRtl ? 'الوقت المتوقع' : 'Empty');

  const triggerNode = (
    <button
      ref={triggerRef}
      type="button"
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        if (isMobile) handleOpenChange(true);
      }}
      aria-label={ariaLabel ?? (isRtl ? 'الوقت المتوقع' : 'Time estimate')}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md text-[11.5px] font-medium tabular-nums transition-colors cursor-pointer disabled:cursor-default disabled:opacity-60',
        variant === 'bordered'
          ? 'min-h-11 md:min-h-8 px-2.5 border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] hover:border-[var(--cu-accent)] text-[var(--cu-text-primary)]'
          : 'min-h-11 md:min-h-6 px-1.5 border border-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[var(--cu-text-secondary)]',
        !value && 'text-[var(--cu-text-muted)]',
        className
      )}
    >
      <Clock className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" strokeWidth={1.75} />
      <span dir="ltr" className={cn('truncate', value ? 'font-mono font-semibold text-[var(--cu-text-primary)]' : '')}>
        {displayText}
      </span>
    </button>
  );

  const panelBody = (
    <div dir={dir} className="space-y-1.5">
      {/* Smart input */}
      <div className="relative">
        <Clock className="w-3.5 h-3.5 text-[var(--cu-text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          dir="auto"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleInputKeyDown}
          placeholder={isRtl ? 'مثال: 9 أو 30 أو 1.5h أو 1h 30m' : 'e.g. 9, 30, 1.5h, 1h 30m'}
          className="w-full min-h-11 md:min-h-8 md:h-8 ps-8 pe-7 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)] focus:ring-2 focus:ring-[var(--cu-accent)]/20"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label={isRtl ? 'مسح' : 'Clear'}
            className="w-10 h-10 md:w-5 md:h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] absolute end-0.5 md:end-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Section header */}
      <div className="px-1.5 pt-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--cu-text-muted)]">
        {query.trim()
          ? isRtl ? 'اقتراحات ذكية' : 'Suggestions'
          : isRtl ? 'اختيارات سريعة' : 'Quick estimates'}
      </div>

      {/* Suggestions list */}
      <div ref={listRef} role="listbox" className="max-h-56 overflow-y-auto space-y-0.5">
        {suggestions.length === 0 ? (
          <div className="py-4 text-center text-[11.5px] text-[var(--cu-text-muted)]">
            {isRtl ? 'اكتب رقماً مثل 30 أو 1.5h' : 'Type a number like 30 or 1.5h'}
          </div>
        ) : (
          suggestions.map((sug, idx) => {
            const isSelected = value === sug.minutes;
            const isActive = idx === activeIndex;
            return (
              <button
                key={sug.minutes}
                type="button"
                role="option"
                aria-selected={isActive}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => commitMinutes(sug.minutes)}
                className={cn(
                  'w-full min-h-11 md:min-h-8 px-2 rounded-md flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors',
                  isActive
                    ? 'bg-black/[0.06] dark:bg-white/[0.08] text-[var(--cu-text-primary)]'
                    : 'text-[var(--cu-text-secondary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                )}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span dir="ltr" className="font-mono font-semibold text-[var(--cu-text-primary)] tabular-nums">
                    {sug.label}
                  </span>
                  <span className="text-[11px] text-[var(--cu-text-muted)] truncate">
                    {sug.sublabel}
                  </span>
                </span>
                {isSelected && (
                  <Check className="w-3.5 h-3.5 text-[var(--cu-accent)] shrink-0" strokeWidth={2.25} />
                )}
              </button>
            );
          })
        )}
      </div>

      {/* Clear current value */}
      {value && value > 0 && (
        <div className="pt-1 border-t border-[var(--cu-border)]">
          <button
            type="button"
            onClick={() => commitMinutes(undefined)}
            className="w-full min-h-11 md:min-h-7 px-2 rounded-md text-[11.5px] font-medium text-danger-text hover:bg-danger-soft flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <X className="w-3 h-3" />
            <span>{isRtl ? 'مسح الوقت المتوقع' : 'Clear estimate'}</span>
          </button>
        </div>
      )}
    </div>
  );

  if (isMobile) {
    return (
      <>
        {triggerNode}
        <ResponsiveOverlay
          open={open}
          onOpenChange={handleOpenChange}
          dir={dir}
          kind="details"
          title={isRtl ? 'الوقت المتوقع' : 'Time estimate'}
          bodyClassName="pt-2 pb-3"
        >
          {panelBody}
        </ResponsiveOverlay>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>{triggerNode}</PopoverTrigger>
      <PopoverContent
        ref={contentRef}
        data-work-popover="true"
        data-work-nested-popover="true"
        align={align}
        sideOffset={6}
        onClick={(e) => e.stopPropagation()}
        className="w-[240px] p-2 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg z-[var(--z-popover)]"
      >
        {panelBody}
      </PopoverContent>
    </Popover>
  );
};
