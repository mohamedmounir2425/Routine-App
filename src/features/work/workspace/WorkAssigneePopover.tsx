import React, { useMemo, useRef, useState } from 'react';
import { Check, Search, UserRound, Users, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { cn } from '../../../lib/utils';
import { useWorkPopoverDismiss } from './useWorkPopoverDismiss';

export interface WorkAssigneeOption {
  id: string;
  label: string;
  initials: string;
  count?: number;
  isMe?: boolean;
}

interface WorkAssigneePopoverBaseProps {
  options: WorkAssigneeOption[];
  unassignedCount?: number;
  dir?: 'ltr' | 'rtl';
  align?: 'start' | 'center' | 'end';
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
  renderTrigger?: (ctx: { open: boolean; label: string; initials?: string }) => React.ReactNode;
}

type WorkAssigneePopoverProps =
  | (WorkAssigneePopoverBaseProps & {
      mode: 'single';
      value?: string;
      onChange: (nextUserId: string | undefined) => void;
    })
  | (WorkAssigneePopoverBaseProps & {
      mode: 'multi';
      selectedIds: string[];
      onChangeIds: (nextIds: string[]) => void;
    });

export const WorkAssigneePopover: React.FC<WorkAssigneePopoverProps> = (props) => {
  const {
    options,
    unassignedCount,
    dir = 'ltr',
    align = 'start',
    disabled = false,
    className,
    ariaLabel,
    renderTrigger,
  } = props;
  const isMobile = useIsMobile();
  const isRtl = dir === 'rtl';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

  useWorkPopoverDismiss(open && !isMobile, () => setOpen(false), [triggerRef, contentRef]);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, query]);

  const selectedSingle =
    props.mode === 'single' ? options.find((o) => o.id === props.value) : undefined;

  const triggerLabel =
    props.mode === 'single'
      ? selectedSingle?.label || (isRtl ? 'غير معيّن' : 'Unassigned')
      : props.selectedIds.length === 0
      ? isRtl
        ? 'المسؤول'
        : 'Assignee'
      : `${isRtl ? 'المسؤول' : 'Assignee'} (${props.selectedIds.length})`;

  const handleToggleMulti = (id: string) => {
    if (props.mode !== 'multi') return;
    if (props.selectedIds.includes(id)) {
      props.onChangeIds(props.selectedIds.filter((item) => item !== id));
    } else {
      props.onChangeIds([...props.selectedIds, id]);
    }
  };

  const handleSelectSingle = (id: string | undefined) => {
    if (props.mode !== 'single') return;
    props.onChange(id);
    setOpen(false);
  };

  const showUnassignedRow =
    !query.trim() ||
    (isRtl ? 'غير معيّن unassigned' : 'unassigned').includes(query.trim().toLowerCase());

  const panelBody = (
    <div dir={dir} className="space-y-1.5">
      {/* Embedded search input */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-[var(--cu-text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          dir="auto"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={isRtl ? 'ابحث عن شخص...' : 'Search by name...'}
          className="w-full min-h-11 md:min-h-8 md:h-8 ps-8 pe-7 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)] focus:ring-2 focus:ring-[var(--cu-accent)]/20"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label={isRtl ? 'مسح البحث' : 'Clear search'}
            className="w-7 h-7 md:w-5 md:h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] absolute end-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      <div className="max-h-60 overflow-y-auto space-y-0.5 pe-0.5">
        <div className="px-2 pt-1 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)] flex items-center justify-between">
          <span>{isRtl ? 'الأشخاص' : 'People'}</span>
          <span className="tabular-nums font-mono">{filteredOptions.length}</span>
        </div>

        {/* Unassigned option */}
        {showUnassignedRow && (
          <button
            type="button"
            onClick={() =>
              props.mode === 'single'
                ? handleSelectSingle(undefined)
                : handleToggleMulti('__unassigned__')
            }
            className="w-full min-h-11 md:min-h-8 md:h-8 px-2 rounded-md flex items-center justify-between gap-2 text-xs text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer text-start transition-colors"
          >
            <span className="flex items-center gap-2 min-w-0">
              <span className="w-5 h-5 rounded-full border border-dashed border-[var(--cu-border-strong)] flex items-center justify-center text-[var(--cu-text-muted)] shrink-0">
                <UserRound className="w-3 h-3" />
              </span>
              <span className="truncate font-medium">
                {isRtl ? 'غير معيّن' : 'Unassigned'}
              </span>
              {typeof unassignedCount === 'number' && (
                <span className="text-[10.5px] font-mono tabular-nums text-[var(--cu-text-muted)]">
                  {unassignedCount}
                </span>
              )}
            </span>
            {props.mode === 'single'
              ? !props.value && <Check className="w-3.5 h-3.5 text-[var(--cu-accent)] shrink-0" />
              : props.selectedIds.includes('__unassigned__') && (
                  <Check className="w-3.5 h-3.5 text-[var(--cu-accent)] shrink-0" />
                )}
          </button>
        )}

        <div className="my-1 mx-1 h-px bg-[var(--cu-border)]" role="separator" />

        {filteredOptions.length === 0 ? (
          <p className="py-4 text-center text-[11px] text-[var(--cu-text-muted)]">
            {isRtl ? 'لا توجد نتائج' : 'No matching people'}
          </p>
        ) : (
          filteredOptions.map((person) => {
            const active =
              props.mode === 'single'
                ? props.value === person.id
                : props.selectedIds.includes(person.id);
            return (
              <button
                key={person.id}
                type="button"
                onClick={() =>
                  props.mode === 'single'
                    ? handleSelectSingle(person.id)
                    : handleToggleMulti(person.id)
                }
                className={cn(
                  'w-full min-h-11 md:min-h-8 md:h-8 px-2 rounded-md flex items-center justify-between gap-2 text-xs hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer text-start transition-colors',
                  active
                    ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] font-semibold'
                    : 'text-[var(--cu-text-primary)]'
                )}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="w-5 h-5 rounded-full bg-[var(--cu-accent)] text-white text-[9px] font-bold flex items-center justify-center shrink-0">
                    {person.initials}
                  </span>
                  <span dir="auto" className="truncate">
                    {person.label}
                  </span>
                  {person.isMe && (
                    <span className="text-[9.5px] font-semibold px-1 py-0.5 rounded bg-black/5 dark:bg-white/10 text-[var(--cu-text-muted)] shrink-0">
                      {isRtl ? 'أنا' : 'Me'}
                    </span>
                  )}
                  {typeof person.count === 'number' && (
                    <span className="text-[10.5px] font-mono tabular-nums text-[var(--cu-text-muted)]">
                      {person.count}
                    </span>
                  )}
                </span>
                {active && <Check className="w-3.5 h-3.5 text-[var(--cu-accent)] shrink-0" />}
              </button>
            );
          })
        )}

        {props.mode === 'multi' && props.selectedIds.length > 0 && (
          <>
            <div className="my-1 mx-1 h-px bg-[var(--cu-border)]" role="separator" />
            <button
              type="button"
              onClick={() => props.onChangeIds([])}
              className="w-full min-h-11 md:min-h-7 px-2 rounded-md text-[11px] font-bold text-[var(--cu-accent)] hover:bg-[var(--cu-accent-soft)] cursor-pointer text-center"
            >
              {isRtl ? 'مسح التحديد' : 'Clear selection'}
            </button>
          </>
        )}
      </div>
    </div>
  );

  const defaultTrigger = (
    <button
      ref={triggerRef}
      type="button"
      dir={dir}
      disabled={disabled}
      aria-label={ariaLabel ?? triggerLabel}
      onClick={isMobile ? () => !disabled && setOpen(true) : undefined}
      className={cn(
        'min-h-11 md:min-h-7 md:h-7 px-2 rounded-md flex items-center gap-1.5 text-xs transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default min-w-0',
        props.mode === 'multi' && props.selectedIds.length > 0
          ? 'border border-[var(--cu-accent)]/40 bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] font-semibold'
          : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[var(--cu-text-secondary)]',
        className
      )}
    >
      {props.mode === 'single' ? (
        selectedSingle ? (
          <>
            <span className="w-5 h-5 rounded-full bg-[var(--cu-accent)] text-white text-[9px] font-bold flex items-center justify-center shrink-0">
              {selectedSingle.initials}
            </span>
            <span dir="auto" className="truncate max-w-[90px] text-[11px] text-[var(--cu-text-primary)]">
              {selectedSingle.label}
            </span>
          </>
        ) : (
          <span className="w-5 h-5 rounded-full border border-dashed border-[var(--cu-border-strong)] flex items-center justify-center text-[var(--cu-text-muted)] shrink-0">
            <UserRound className="w-3 h-3" />
          </span>
        )
      ) : (
        <>
          <Users className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
          <span className="truncate text-[11px] font-semibold">{triggerLabel}</span>
        </>
      )}
    </button>
  );

  const triggerElement = renderTrigger ? (
    <button
      ref={triggerRef}
      type="button"
      dir={dir}
      disabled={disabled}
      aria-label={ariaLabel ?? triggerLabel}
      onClick={isMobile ? () => !disabled && setOpen(true) : undefined}
      className={cn('cursor-pointer disabled:opacity-60 disabled:cursor-default', className)}
    >
      {renderTrigger({ open, label: triggerLabel, initials: selectedSingle?.initials })}
    </button>
  ) : (
    defaultTrigger
  );

  if (isMobile) {
    return (
      <>
        {triggerElement}
        <ResponsiveOverlay
          open={open}
          onOpenChange={setOpen}
          dir={dir}
          kind="details"
          title={props.mode === 'single' ? (isRtl ? 'تعيين مسؤول' : 'Assign person') : isRtl ? 'تصفية حسب المسؤول' : 'Assignees'}
          bodyClassName="py-3"
        >
          {panelBody}
        </ResponsiveOverlay>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{triggerElement}</PopoverTrigger>
      <PopoverContent
        ref={contentRef}
        dir={dir}
        align={align}
        data-work-popover="true"
        className="w-64 p-2 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg z-[var(--z-popover)]"
      >
        {panelBody}
      </PopoverContent>
    </Popover>
  );
};
