import React, { useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { useWorkPopoverDismiss } from './useWorkPopoverDismiss';

export interface WorkCompactSelectOption {
  value: string;
  label: string;
  color?: string;
  icon?: React.ReactNode;
  sublabel?: string;
  group?: string;
  shortcut?: string;
}

interface WorkCompactSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: WorkCompactSelectOption[];
  placeholder?: string;
  emptyLabel?: string;
  searchable?: boolean;
  variant?: 'borderless' | 'bordered';
  menuWidth?: number;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
  align?: 'start' | 'center' | 'end';
  dir?: 'ltr' | 'rtl';
  allowClear?: boolean;
  fitContent?: boolean;
  renderTrigger?: () => React.ReactNode;
}

export const WorkCompactSelect: React.FC<WorkCompactSelectProps> = (props) => {
  const {
    value,
    onChange,
    options,
    placeholder = 'Empty',
    emptyLabel,
    variant = 'borderless',
    disabled = false,
    className = '',
    ariaLabel,
    dir = 'ltr',
    allowClear,
    fitContent = false,
    renderTrigger,
  } = props;
  const [open, setOpen] = useState(false);

  if (open) {
    return <WorkCompactSelectOpen {...props} onClose={() => setOpen(false)} />;
  }

  const isRtl = dir === 'rtl';
  const selected = options.find((opt) => opt.value === value);
  const canClear = Boolean((allowClear ?? Boolean(emptyLabel)) && !disabled && selected && value !== '');
  const triggerClass =
    variant === 'bordered'
      ? 'h-8 px-2.5 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] hover:bg-[var(--cu-bg-surface-hover)] text-[13px] font-medium'
      : 'h-[30px] px-2 rounded-md border border-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[13px] font-medium';

  return (
    <button
      type="button"
      dir={dir}
      disabled={disabled}
      aria-label={ariaLabel}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) setOpen(true);
      }}
      className={cn(
        'group/select',
        renderTrigger || fitContent ? 'w-auto max-w-full' : 'w-full',
        'flex items-center text-start transition-colors cursor-pointer disabled:cursor-default disabled:opacity-65 min-w-0',
        renderTrigger
          ? undefined
          : cn(fitContent ? 'justify-start gap-1.5' : 'justify-between gap-1.5', triggerClass),
        className
      )}
    >
      {renderTrigger ? (
        renderTrigger()
      ) : (
        <>
          <span className={cn('flex items-center gap-1.5 min-w-0', fitContent ? 'shrink' : 'flex-1')}>
            {selected?.icon ? (
              <span className="shrink-0 flex items-center">{selected.icon}</span>
            ) : selected?.color ? (
              <span
                className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                style={{ backgroundColor: selected.color }}
              />
            ) : null}
            <span
              dir="auto"
              className={`truncate ${
                selected ? 'text-[var(--cu-text-primary)]' : 'text-[var(--cu-text-muted)]'
              }`}
            >
              {selected ? selected.label : placeholder}
            </span>
          </span>
          {!disabled && (
            <span className="flex items-center gap-0.5 shrink-0">
              {canClear && (
                <span
                  role="button"
                  tabIndex={0}
                  aria-label={isRtl ? 'مسح الاختيار' : 'Clear selection'}
                  title={isRtl ? 'مسح الاختيار' : 'Clear'}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    onChange('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.stopPropagation();
                      e.preventDefault();
                      onChange('');
                    }
                  }}
                  className="w-4 h-4 rounded hover:bg-black/10 dark:hover:bg-white/15 flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-pointer transition-all md:w-0 md:overflow-hidden md:opacity-0 md:pointer-events-none md:group-hover/select:w-4 md:group-hover/select:opacity-100 md:group-hover/select:pointer-events-auto md:group-focus-within/select:w-4 md:group-focus-within/select:opacity-100 md:group-focus-within/select:pointer-events-auto"
                >
                  <X className="w-3 h-3" strokeWidth={2} />
                </span>
              )}
              <ChevronDown
                className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0 opacity-70"
                strokeWidth={1.75}
              />
            </span>
          )}
        </>
      )}
    </button>
  );
};

const WorkCompactSelectOpen: React.FC<
  WorkCompactSelectProps & { onClose: () => void }
> = ({
  value,
  onChange,
  options,
  placeholder = 'Empty',
  emptyLabel,
  searchable,
  variant = 'borderless',
  menuWidth = 280,
  disabled = false,
  className = '',
  ariaLabel,
  align = 'start',
  dir = 'ltr',
  allowClear,
  fitContent = false,
  renderTrigger,
  onClose,
}) => {
  const isMobile = useIsMobile();
  const [query, setQuery] = useState('');
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const isRtl = dir === 'rtl';
  const searchPlaceholder = isRtl ? 'بحث...' : 'Search...';
  const clearLabel = isRtl ? 'مسح البحث' : 'Clear search';
  const noMatchesLabel = isRtl ? 'لا توجد نتائج' : 'No matches found';

  const showSearch = searchable ?? options.length > 5;
  const selected = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.sublabel?.toLowerCase().includes(q) ?? false) ||
        (opt.group?.toLowerCase().includes(q) ?? false)
    );
  }, [options, query]);

  const groupedSections = useMemo(() => {
    const hasGroups = filtered.some((opt) => Boolean(opt.group));
    if (!hasGroups) return [{ group: null as string | null, items: filtered }];
    const map = new Map<string, WorkCompactSelectOption[]>();
    for (const opt of filtered) {
      const key = opt.group || (isRtl ? 'أخرى' : 'Other');
      const arr = map.get(key) ?? [];
      arr.push(opt);
      map.set(key, arr);
    }
    return [...map.entries()].map(([group, items]) => ({ group, items }));
  }, [filtered, isRtl]);

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setQuery('');
      onClose();
    }
  };

  useWorkPopoverDismiss(!isMobile, () => handleOpenChange(false), [triggerRef, contentRef]);

  const triggerClass =
    variant === 'bordered'
      ? 'h-8 px-2.5 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] hover:bg-[var(--cu-bg-surface-hover)] text-[13px] font-medium'
      : 'h-[30px] px-2 rounded-md border border-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.06] data-[state=open]:bg-black/[0.05] dark:data-[state=open]:bg-white/[0.08] data-[state=open]:border-[var(--cu-border)] text-[13px] font-medium';

  const canClear = Boolean((allowClear ?? Boolean(emptyLabel)) && !disabled && selected && value !== '');

  const triggerButton = (
    <button
      ref={triggerRef}
      type="button"
      dir={dir}
      disabled={disabled}
      aria-label={ariaLabel}
      onClick={(e) => {
        e.stopPropagation();
        if (isMobile) handleOpenChange(false);
      }}
      className={cn(
        'group/select',
        renderTrigger || fitContent ? 'w-auto max-w-full' : 'w-full',
        'flex items-center text-start transition-colors cursor-pointer disabled:cursor-default disabled:opacity-65 min-w-0',
        renderTrigger
          ? undefined
          : cn(fitContent ? 'justify-start gap-1.5' : 'justify-between gap-1.5', triggerClass),
        className
      )}
    >
      {renderTrigger ? (
        renderTrigger()
      ) : (
        <>
          <span className={cn('flex items-center gap-1.5 min-w-0', fitContent ? 'shrink' : 'flex-1')}>
            {selected?.icon ? (
              <span className="shrink-0 flex items-center">{selected.icon}</span>
            ) : selected?.color ? (
              <span
                className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                style={{ backgroundColor: selected.color }}
              />
            ) : null}
            <span
              dir="auto"
              className={`truncate ${
                selected ? 'text-[var(--cu-text-primary)]' : 'text-[var(--cu-text-muted)]'
              }`}
            >
              {selected ? selected.label : placeholder}
            </span>
          </span>
          {!disabled && (
            <span className="flex items-center gap-0.5 shrink-0">
              {canClear && (
                <span
                  role="button"
                  tabIndex={0}
                  aria-label={isRtl ? 'مسح الاختيار' : 'Clear selection'}
                  title={isRtl ? 'مسح الاختيار' : 'Clear'}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    onChange('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.stopPropagation();
                      e.preventDefault();
                      onChange('');
                    }
                  }}
                  className="w-4 h-4 rounded hover:bg-black/10 dark:hover:bg-white/15 flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-pointer transition-all md:w-0 md:overflow-hidden md:opacity-0 md:pointer-events-none md:group-hover/select:w-4 md:group-hover/select:opacity-100 md:group-hover/select:pointer-events-auto md:group-focus-within/select:w-4 md:group-focus-within/select:opacity-100 md:group-focus-within/select:pointer-events-auto"
                >
                  <X className="w-3 h-3" strokeWidth={2} />
                </span>
              )}
              <ChevronDown
                className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0 opacity-70"
                strokeWidth={1.75}
              />
            </span>
          )}
        </>
      )}
    </button>
  );

  const listBody = (
    <div dir={dir} className="space-y-1">
      {showSearch && (
        <div className="relative px-0.5 pb-1">
          <Search
            className="w-3.5 h-3.5 text-[var(--cu-text-muted)] absolute start-2.5 top-[calc(50%-2px)] -translate-y-1/2 pointer-events-none"
            strokeWidth={1.75}
          />
          <input
            ref={searchInputRef}
            type="text"
            dir={query ? 'auto' : dir}
            autoFocus={!isMobile}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full min-h-11 md:min-h-8 md:h-8 ps-8 pe-11 md:pe-7 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[12.5px] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)] focus:ring-2 focus:ring-[var(--cu-accent)]/25"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                searchInputRef.current?.focus();
              }}
              className="min-w-11 min-h-11 md:min-w-5 md:min-h-5 md:w-5 md:h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] absolute end-0.5 md:end-2 top-[calc(50%-2px)] -translate-y-1/2 cursor-pointer"
              aria-label={clearLabel}
            >
              <X className="w-3 h-3" strokeWidth={1.75} />
            </button>
          )}
        </div>
      )}

      <div className={cn('overflow-y-auto space-y-0.5', isMobile ? 'max-h-[55dvh]' : 'max-h-[260px]')}>
        {emptyLabel !== undefined && !query && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              handleOpenChange(false);
            }}
            className={`w-full min-h-11 md:min-h-8 md:h-8 px-2.5 rounded-md flex items-center justify-between gap-2 text-[12.5px] text-start cursor-pointer transition-colors ${
              !value
                ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] font-semibold'
                : 'text-[var(--cu-text-muted)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
            }`}
          >
            <span dir="auto" className="truncate">{emptyLabel}</span>
            {!value && <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />}
          </button>
        )}

        {filtered.length === 0 ? (
          <div className="py-5 text-center text-[12px] text-[var(--cu-text-muted)]">
            {noMatchesLabel}
          </div>
        ) : (
          groupedSections.map((section, idx) => (
            <div key={section.group ?? 'default'} className="space-y-0.5">
              {section.group && (
                <div
                  className={cn(
                    'px-2.5 pt-2 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]',
                    idx > 0 && 'mt-1 border-t border-[var(--cu-border)]'
                  )}
                >
                  {section.group}
                </div>
              )}
              {section.items.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      handleOpenChange(false);
                    }}
                    className={`w-full min-h-11 md:min-h-8 md:h-8 px-2.5 rounded-md flex items-center justify-between gap-2 text-[12.5px] text-start cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] font-semibold'
                        : 'text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0 flex-1">
                      {opt.icon ? (
                        <span className="shrink-0 flex items-center">{opt.icon}</span>
                      ) : opt.color ? (
                        <span
                          className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                          style={{ backgroundColor: opt.color }}
                        />
                      ) : null}
                      <span dir="auto" className="truncate">
                        {opt.label}
                      </span>
                      {opt.sublabel && (
                        <span dir="auto" className="text-[11px] text-[var(--cu-text-muted)] truncate">
                          {opt.sublabel}
                        </span>
                      )}
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      {isSelected && <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />}
                      {opt.shortcut && (
                        <span className="hidden md:inline text-[10px] font-mono text-[var(--cu-text-muted)] opacity-80">
                          {opt.shortcut}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          ))
        )}
      </div>
    </div>
  );

  if (isMobile) {
    return (
      <>
        {triggerButton}
        <ResponsiveOverlay
          open
          onOpenChange={handleOpenChange}
          dir={dir}
          kind="details"
          title={ariaLabel || placeholder}
          bodyClassName="pt-3"
        >
          {listBody}
        </ResponsiveOverlay>
      </>
    );
  }

  return (
    <Popover open onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>{triggerButton}</PopoverTrigger>
      <PopoverContent
        ref={contentRef}
        data-work-popover="true"
        dir={dir}
        align={align}
        collisionPadding={12}
        style={{ width: menuWidth }}
        className="max-w-[calc(100vw-24px)] p-1.5 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg z-[var(--z-popover)]"
      >
        {listBody}
      </PopoverContent>
    </Popover>
  );
};
