import React, { useMemo, useRef, useState } from 'react';
import { Check, Plus, Search, Tag, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { cn } from '../../../lib/utils';
import { useWorkPopoverDismiss } from './useWorkPopoverDismiss';

interface WorkTagsPopoverProps {
  value: string[];
  availableTags?: string[];
  onChange: (nextTags: string[]) => void;
  disabled?: boolean;
  dir?: 'ltr' | 'rtl';
  align?: 'start' | 'center' | 'end';
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
  renderTrigger?: (ctx: { open: boolean; tags: string[] }) => React.ReactNode;
}

function normalizeTag(raw: string): string {
  return raw.trim().replace(/^#+/, '').trim();
}

export const WorkTagsPopover: React.FC<WorkTagsPopoverProps> = (props) => {
  const {
    value,
    disabled = false,
    dir = 'ltr',
    placeholder,
    className,
    ariaLabel,
    renderTrigger,
  } = props;
  const [open, setOpen] = useState(false);

  if (open) {
    return <WorkTagsPopoverOpen {...props} onClose={() => setOpen(false)} />;
  }

  const isRtl = dir === 'rtl';
  const resolvedPlaceholder = placeholder ?? (isRtl ? 'الوسوم...' : 'Tags');

  if (renderTrigger) {
    return (
      <button
        type="button"
        dir={dir}
        disabled={disabled}
        aria-label={ariaLabel ?? resolvedPlaceholder}
        onClick={(e) => {
          e.stopPropagation();
          if (!disabled) setOpen(true);
        }}
        className={cn('inline-flex items-center cursor-pointer disabled:opacity-60 disabled:cursor-default', className)}
      >
        {renderTrigger({ open: false, tags: value })}
      </button>
    );
  }

  return (
    <button
      type="button"
      dir={dir}
      disabled={disabled}
      aria-label={ariaLabel ?? resolvedPlaceholder}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) setOpen(true);
      }}
      className={cn(
        'w-full min-h-8 md:h-8 px-2.5 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] hover:bg-[var(--cu-bg-surface-hover)] flex items-center gap-1.5 text-start text-xs transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default min-w-0',
        className
      )}
    >
      <Tag className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" strokeWidth={1.75} />
      {value.length === 0 ? (
        <span className="text-[var(--cu-text-muted)] truncate">{resolvedPlaceholder}</span>
      ) : (
        <span className="flex items-center gap-1 min-w-0 flex-1 overflow-hidden">
          {value.slice(0, 2).map((tag) => (
            <span
              key={tag}
              dir="auto"
              className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[11px] font-semibold truncate max-w-[96px]"
            >
              #{tag}
            </span>
          ))}
          {value.length > 2 && (
            <span className="text-[10.5px] font-mono text-[var(--cu-text-muted)] shrink-0">
              +{value.length - 2}
            </span>
          )}
        </span>
      )}
    </button>
  );
};

const WorkTagsPopoverOpen: React.FC<
  WorkTagsPopoverProps & { onClose: () => void }
> = ({
  value,
  availableTags = [],
  onChange,
  disabled = false,
  dir = 'ltr',
  align = 'start',
  placeholder,
  className,
  ariaLabel,
  renderTrigger,
  onClose,
}) => {
  const isMobile = useIsMobile();
  const isRtl = dir === 'rtl';
  const [query, setQuery] = useState('');
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useWorkPopoverDismiss(!isMobile, onClose, [triggerRef, contentRef]);

  const allOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of [...value, ...availableTags]) {
      const cleaned = normalizeTag(t);
      if (cleaned && !map.has(cleaned.toLowerCase())) {
        map.set(cleaned.toLowerCase(), cleaned);
      }
    }
    return [...map.values()].sort((a, b) => a.localeCompare(b));
  }, [value, availableTags]);

  const filtered = useMemo(() => {
    const q = normalizeTag(query).toLowerCase();
    if (!q) return allOptions;
    return allOptions.filter((t) => t.toLowerCase().includes(q));
  }, [allOptions, query]);

  const normalizedQuery = normalizeTag(query);
  const canCreate =
    normalizedQuery.length > 0 &&
    !allOptions.some((t) => t.toLowerCase() === normalizedQuery.toLowerCase());

  const isSelected = (tag: string) =>
    value.some((v) => v.toLowerCase() === tag.toLowerCase());

  const toggleTag = (tag: string) => {
    const cleaned = normalizeTag(tag);
    if (!cleaned) return;
    if (isSelected(cleaned)) {
      onChange(value.filter((v) => v.toLowerCase() !== cleaned.toLowerCase()));
    } else {
      onChange([...value, cleaned]);
    }
  };

  const handleCreate = () => {
    if (!canCreate) return;
    toggleTag(normalizedQuery);
    setQuery('');
    searchInputRef.current?.focus();
  };

  const resolvedPlaceholder = placeholder ?? (isRtl ? 'الوسوم...' : 'Tags');
  const searchPlaceholder = isRtl ? 'ابحث أو أضف وسماً...' : 'Search or create tag...';

  const triggerNode = renderTrigger ? (
    <button
      ref={triggerRef}
      type="button"
      dir={dir}
      disabled={disabled}
      aria-label={ariaLabel ?? resolvedPlaceholder}
      onClick={(e) => {
        e.stopPropagation();
        if (isMobile) onClose();
      }}
      className={cn('inline-flex items-center cursor-pointer disabled:opacity-60 disabled:cursor-default', className)}
    >
      {renderTrigger({ open: true, tags: value })}
    </button>
  ) : (
    <button
      ref={triggerRef}
      type="button"
      dir={dir}
      disabled={disabled}
      aria-label={ariaLabel ?? resolvedPlaceholder}
      onClick={(e) => {
        e.stopPropagation();
        if (isMobile) onClose();
      }}
      className={cn(
        'w-full min-h-8 md:h-8 px-2.5 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] hover:bg-[var(--cu-bg-surface-hover)] flex items-center gap-1.5 text-start text-xs transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default min-w-0',
        className
      )}
    >
      <Tag className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" strokeWidth={1.75} />
      {value.length === 0 ? (
        <span className="text-[var(--cu-text-muted)] truncate">{resolvedPlaceholder}</span>
      ) : (
        <span className="flex items-center gap-1 min-w-0 flex-1 overflow-hidden">
          {value.slice(0, 2).map((tag) => (
            <span
              key={tag}
              dir="auto"
              className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[11px] font-semibold truncate max-w-[96px]"
            >
              #{tag}
            </span>
          ))}
          {value.length > 2 && (
            <span className="text-[10.5px] font-mono text-[var(--cu-text-muted)] shrink-0">
              +{value.length - 2}
            </span>
          )}
        </span>
      )}
    </button>
  );

  const panelContent = (
    <div dir={dir} className="space-y-2">
      {/* Selected Chips Bar */}
      {value.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-[var(--cu-border)]">
          {value.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 ps-2 pe-1 py-0.5 min-h-7 md:min-h-6 rounded-md bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-xs font-semibold"
            >
              <span dir="auto" className="truncate max-w-[140px]">#{tag}</span>
              <button
                type="button"
                onClick={() => toggleTag(tag)}
                aria-label={isRtl ? `إزالة الوسم ${tag}` : `Remove tag ${tag}`}
                className="min-w-6 min-h-6 md:min-w-4 md:min-h-4 rounded flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-3 h-3" strokeWidth={2} />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Search / Create Input */}
      <div className="relative">
        <Search
          className="w-3.5 h-3.5 text-[var(--cu-text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
          strokeWidth={1.75}
        />
        <input
          ref={searchInputRef}
          type="text"
          dir="auto"
          autoFocus={!isMobile}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && canCreate) {
              e.preventDefault();
              handleCreate();
            }
          }}
          placeholder={searchPlaceholder}
          className="w-full min-h-11 md:min-h-8 md:h-8 ps-8 pe-11 md:pe-7 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)] focus:ring-2 focus:ring-[var(--cu-accent)]/25"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              searchInputRef.current?.focus();
            }}
            aria-label={isRtl ? 'مسح البحث' : 'Clear search'}
            className="min-w-11 min-h-11 md:min-w-5 md:min-h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] absolute end-0.5 md:end-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
          >
            <X className="w-3 h-3" strokeWidth={1.75} />
          </button>
        )}
      </div>

      {/* Create Row */}
      {canCreate && (
        <button
          type="button"
          onClick={handleCreate}
          className="w-full min-h-11 md:min-h-8 px-2.5 rounded-md flex items-center gap-2 text-xs font-semibold text-[var(--cu-accent)] bg-[var(--cu-accent-soft)]/70 hover:bg-[var(--cu-accent-soft)] cursor-pointer transition-colors"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span dir="auto" className="truncate">
            {isRtl ? `إنشاء "${normalizedQuery}"` : `Create "${normalizedQuery}"`}
          </span>
        </button>
      )}

      {/* Existing Options */}
      <div className={cn('overflow-y-auto space-y-0.5', isMobile ? 'max-h-[45dvh]' : 'max-h-[220px]')}>
        {filtered.length === 0 && !canCreate ? (
          <div className="py-5 text-center text-xs text-[var(--cu-text-muted)]">
            {isRtl ? 'لا توجد وسوم بعد' : 'No tags yet'}
          </div>
        ) : (
          filtered.map((tag) => {
            const active = isSelected(tag);
            return (
              <button
                key={tag}
                type="button"
                onClick={() => toggleTag(tag)}
                className={cn(
                  'w-full min-h-11 md:min-h-8 px-2.5 rounded-md flex items-center justify-between gap-2 text-xs text-start cursor-pointer transition-colors',
                  active
                    ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] font-semibold'
                    : 'text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                )}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Tag className="w-3 h-3 shrink-0 opacity-70" />
                  <span dir="auto" className="truncate">{tag}</span>
                </span>
                {active && <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />}
              </button>
            );
          })
        )}
      </div>
    </div>
  );

  if (isMobile) {
    return (
      <>
        {triggerNode}
        <ResponsiveOverlay
          open
          onOpenChange={(next) => {
            if (!next) onClose();
          }}
          dir={dir}
          kind="details"
          title={isRtl ? 'الوسوم (Tags)' : 'Tags'}
          bodyClassName="pt-3"
        >
          {panelContent}
        </ResponsiveOverlay>
      </>
    );
  }

  return (
    <Popover
      open
      onOpenChange={(next) => {
        if (!next) {
          setQuery('');
          onClose();
        }
      }}
    >
      <PopoverTrigger asChild>{triggerNode}</PopoverTrigger>
      <PopoverContent
        ref={contentRef}
        data-work-popover="true"
        dir={dir}
        align={align}
        className="w-[268px] max-w-[calc(100vw-24px)] p-2 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg z-[var(--z-popover)]"
      >
        {panelContent}
      </PopoverContent>
    </Popover>
  );
};
