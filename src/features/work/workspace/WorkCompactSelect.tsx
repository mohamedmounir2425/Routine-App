import React, { useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { useWorkPopoverDismiss } from './useWorkPopoverDismiss';

export interface WorkCompactSelectOption {
  value: string;
  label: string;
  color?: string;
  icon?: React.ReactNode;
  sublabel?: string;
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
}

export const WorkCompactSelect: React.FC<WorkCompactSelectProps> = ({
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
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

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
        (opt.sublabel?.toLowerCase().includes(q) ?? false)
    );
  }, [options, query]);

  const handleOpenChange = (next: boolean) => {
    if (disabled) return;
    setOpen(next);
    if (!next) setQuery('');
  };

  useWorkPopoverDismiss(open, () => handleOpenChange(false), [triggerRef, contentRef]);

  const triggerClass =
    variant === 'bordered'
      ? 'h-8 px-2.5 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] hover:bg-[var(--cu-bg-surface-hover)] text-[13px] font-medium'
      : 'h-[30px] px-2 rounded-md border border-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.06] data-[state=open]:bg-black/[0.05] dark:data-[state=open]:bg-white/[0.08] data-[state=open]:border-[var(--cu-border)] text-[13px] font-medium';

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          ref={triggerRef}
          type="button"
          dir="ltr"
          disabled={disabled}
          aria-label={ariaLabel}
          className={`w-full flex items-center justify-between gap-1.5 text-start transition-colors cursor-pointer disabled:cursor-default disabled:opacity-65 min-w-0 ${triggerClass} ${className}`}
        >
          <span className="flex items-center gap-1.5 min-w-0 flex-1">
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
            <ChevronDown
              className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0 opacity-70"
              strokeWidth={1.75}
            />
          )}
        </button>
      </PopoverTrigger>

      <PopoverContent
        ref={contentRef}
        data-work-popover="true"
        dir="ltr"
        align={align}
        style={{ width: menuWidth }}
        className="max-w-[calc(100vw-24px)] p-1.5 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg"
      >
        {showSearch && (
          <div className="relative mb-1.5 px-0.5">
            <Search
              className="w-3.5 h-3.5 text-[var(--cu-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.75}
            />
            <input
              type="text"
              dir="auto"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search..."
              className="w-full h-8 pl-8 pr-7 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[12.5px] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[#7b68ee]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="w-5 h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3 h-3" strokeWidth={1.75} />
              </button>
            )}
          </div>
        )}

        <div className="max-h-[260px] overflow-y-auto space-y-0.5">
          {emptyLabel !== undefined && !query && (
            <button
              type="button"
              onClick={() => {
                onChange('');
                setOpen(false);
                setQuery('');
              }}
              className={`w-full h-8 px-2.5 rounded-md flex items-center justify-between gap-2 text-[12.5px] text-start cursor-pointer transition-colors ${
                !value
                  ? 'bg-[#7b68ee]/12 text-[#7b68ee] font-semibold'
                  : 'text-[var(--cu-text-muted)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
              }`}
            >
              <span className="truncate">{emptyLabel}</span>
              {!value && <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />}
            </button>
          )}

          {filtered.length === 0 ? (
            <div className="py-5 text-center text-[12px] text-[var(--cu-text-muted)]">
              No matches found
            </div>
          ) : (
            filtered.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                    setQuery('');
                  }}
                  className={`w-full h-8 px-2.5 rounded-md flex items-center justify-between gap-2 text-[12.5px] text-start cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#7b68ee]/12 text-[#7b68ee] font-semibold'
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
                      <span className="text-[11px] text-[var(--cu-text-muted)] truncate">
                        {opt.sublabel}
                      </span>
                    )}
                  </span>
                  {isSelected && <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />}
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};
