import React, { useMemo, useRef, useState } from 'react';
import { Check, Search, UserPlus, UserRound, Users, X } from 'lucide-react';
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
  avatarUrl?: string;
  email?: string;
  isExternal?: boolean;
}

const EXTERNAL_AVATAR_PALETTE = [
  '#0ca678',
  '#f59e0b',
  '#ec4899',
  '#0284c7',
  '#8b5cf6',
  '#ef4444',
  '#14b8a6',
];

function colorForPersonId(id: string, isExternal?: boolean): string {
  if (!isExternal) return 'var(--cu-accent)';
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return EXTERNAL_AVATAR_PALETTE[Math.abs(hash) % EXTERNAL_AVATAR_PALETTE.length];
}

const AssigneeAvatarDot: React.FC<{
  id: string;
  label: string;
  initials: string;
  avatarUrl?: string;
  isExternal?: boolean;
  sizeClass?: string;
  ringClass?: string;
}> = ({
  id,
  label,
  initials,
  avatarUrl,
  isExternal,
  sizeClass = 'w-5 h-5 text-[9px]',
  ringClass = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  React.useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);
  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={label}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={cn(
          sizeClass,
          'rounded-full object-cover shrink-0 bg-[var(--cu-bg-surface)]',
          ringClass
        )}
      />
    );
  }
  return (
    <span
      style={{ backgroundColor: colorForPersonId(id, isExternal) }}
      className={cn(
        sizeClass,
        'rounded-full text-white font-bold flex items-center justify-center shrink-0',
        ringClass
      )}
    >
      {initials}
    </span>
  );
};

interface WorkAssigneePopoverBaseProps {
  options: WorkAssigneeOption[];
  unassignedCount?: number;
  dir?: 'ltr' | 'rtl';
  align?: 'start' | 'center' | 'end';
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
  /** Shows avatar stack when used for task assignment (vs filter pill) */
  triggerVariant?: 'filter' | 'avatars';
  /** Allow typing a name-only external collaborator (no Gmail required) */
  onCreateExternal?: (name: string) => WorkAssigneeOption | void;
  /** Allow removing an external collaborator from the workspace list */
  onRemoveExternal?: (id: string) => void;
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
  const [open, setOpen] = useState(false);

  if (open) {
    return <WorkAssigneePopoverOpen {...props} onClose={() => setOpen(false)} />;
  }

  const {
    options,
    dir = 'ltr',
    disabled = false,
    className,
    ariaLabel,
    triggerVariant = 'filter',
    renderTrigger,
  } = props;
  const isRtl = dir === 'rtl';

  const selectedSingle =
    props.mode === 'single' ? options.find((o) => o.id === props.value) : undefined;

  const selectedMultiList =
    props.mode === 'multi' && props.selectedIds.length > 0
      ? (() => {
          const byId = new Map(options.map((o) => [o.id, o]));
          return props.selectedIds
            .filter((id) => id !== '__unassigned__')
            .map((id) => byId.get(id))
            .filter((o): o is WorkAssigneeOption => Boolean(o));
        })()
      : [];

  const triggerLabel =
    props.mode === 'single'
      ? selectedSingle?.label || (isRtl ? 'غير معيّن' : 'Unassigned')
      : selectedMultiList.length === 0
      ? triggerVariant === 'avatars'
        ? isRtl ? 'غير معيّن' : 'Unassigned'
        : isRtl ? 'المسؤول' : 'Assignee'
      : triggerVariant === 'avatars'
      ? selectedMultiList.map((p) => p.label).join(', ')
      : `${isRtl ? 'المسؤول' : 'Assignee'} (${props.selectedIds.length})`;

  const handleOpen = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!disabled) setOpen(true);
  };

  if (renderTrigger) {
    return (
      <button
        type="button"
        dir={dir}
        disabled={disabled}
        aria-label={ariaLabel ?? triggerLabel}
        onClick={handleOpen}
        className={cn('cursor-pointer disabled:opacity-60 disabled:cursor-default', className)}
      >
        {renderTrigger({ open: false, label: triggerLabel, initials: selectedSingle?.initials })}
      </button>
    );
  }

  return (
    <button
      type="button"
      dir={dir}
      disabled={disabled}
      aria-label={ariaLabel ?? triggerLabel}
      onClick={handleOpen}
      className={cn(
        'min-h-11 md:min-h-7 md:h-7 px-1.5 rounded-md flex items-center gap-1.5 text-xs transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default min-w-0',
        props.mode === 'multi' && triggerVariant === 'filter' && props.selectedIds.length > 0
          ? 'border border-[var(--cu-accent)]/40 bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] font-semibold'
          : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[var(--cu-text-secondary)]',
        className
      )}
    >
      {props.mode === 'single' ? (
        selectedSingle ? (
          <>
            <AssigneeAvatarDot
              id={selectedSingle.id}
              label={selectedSingle.label}
              initials={selectedSingle.initials}
              avatarUrl={selectedSingle.avatarUrl}
              isExternal={selectedSingle.isExternal}
            />
            <span dir="auto" className="truncate max-w-[90px] text-[11px] text-[var(--cu-text-primary)]">
              {selectedSingle.label}
            </span>
          </>
        ) : (
          <span className="w-5 h-5 rounded-full border border-dashed border-[var(--cu-border-strong)] flex items-center justify-center text-[var(--cu-text-muted)] shrink-0">
            <UserRound className="w-3 h-3" />
          </span>
        )
      ) : triggerVariant === 'avatars' ? (
        selectedMultiList.length === 0 ? (
          <span className="w-5 h-5 rounded-full border border-dashed border-[var(--cu-border-strong)] flex items-center justify-center text-[var(--cu-text-muted)] shrink-0">
            <UserRound className="w-3 h-3" />
          </span>
        ) : (
          <span className="flex items-center gap-1.5 min-w-0">
            <span className="flex items-center -space-x-1.5 rtl:space-x-reverse shrink-0">
              {selectedMultiList.slice(0, 3).map((person) => (
                <AssigneeAvatarDot
                  key={person.id}
                  id={person.id}
                  label={person.label}
                  initials={person.initials}
                  avatarUrl={person.avatarUrl}
                  isExternal={person.isExternal}
                  ringClass="ring-1 ring-[var(--cu-bg-surface)]"
                />
              ))}
              {selectedMultiList.length > 3 && (
                <span className="w-5 h-5 rounded-full bg-black/70 text-white text-[9px] font-bold flex items-center justify-center ring-1 ring-[var(--cu-bg-surface)] shrink-0">
                  +{selectedMultiList.length - 3}
                </span>
              )}
            </span>
            {selectedMultiList.length <= 2 && (
              <span dir="auto" className="truncate max-w-[92px] text-[11px] text-[var(--cu-text-primary)] hidden sm:inline">
                {selectedMultiList.map((p) => p.label.split(' ')[0]).join(', ')}
              </span>
            )}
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
};

const WorkAssigneePopoverOpen: React.FC<
  WorkAssigneePopoverProps & { onClose: () => void }
> = (props) => {
  const {
    options,
    unassignedCount,
    dir = 'ltr',
    align = 'start',
    disabled = false,
    className,
    ariaLabel,
    triggerVariant = 'filter',
    onCreateExternal,
    onRemoveExternal,
    renderTrigger,
    onClose,
  } = props;
  const isMobile = useIsMobile();
  const isRtl = dir === 'rtl';
  const [query, setQuery] = useState('');
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

  useWorkPopoverDismiss(!isMobile, onClose, [triggerRef, contentRef]);

  const trimmedQuery = query.trim();
  const filteredOptions = useMemo(() => {
    const q = trimmedQuery.toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.email && o.email.toLowerCase().includes(q))
    );
  }, [options, trimmedQuery]);

  const canCreateExternal =
    Boolean(onCreateExternal) &&
    trimmedQuery.length >= 2 &&
    !options.some((o) => o.label.toLowerCase() === trimmedQuery.toLowerCase());

  const selectedSingle =
    props.mode === 'single' ? options.find((o) => o.id === props.value) : undefined;

  const selectedMultiList = useMemo(() => {
    if (props.mode !== 'multi') return [];
    const byId = new Map(options.map((o) => [o.id, o]));
    return props.selectedIds
      .filter((id) => id !== '__unassigned__')
      .map((id) => byId.get(id))
      .filter((o): o is WorkAssigneeOption => Boolean(o));
  }, [props, options]);

  const triggerLabel =
    props.mode === 'single'
      ? selectedSingle?.label || (isRtl ? 'غير معيّن' : 'Unassigned')
      : selectedMultiList.length === 0
      ? triggerVariant === 'avatars'
        ? isRtl ? 'غير معيّن' : 'Unassigned'
        : isRtl ? 'المسؤول' : 'Assignee'
      : triggerVariant === 'avatars'
      ? selectedMultiList.map((p) => p.label).join(', ')
      : `${isRtl ? 'المسؤول' : 'Assignee'} (${props.selectedIds.length})`;

  const handleToggleMulti = (id: string) => {
    if (props.mode !== 'multi') return;
    if (id === '__unassigned__') {
      props.onChangeIds(props.selectedIds.includes('__unassigned__') ? [] : ['__unassigned__']);
      return;
    }
    const base = props.selectedIds.filter((item) => item !== '__unassigned__');
    if (base.includes(id)) {
      props.onChangeIds(base.filter((item) => item !== id));
    } else {
      props.onChangeIds([...base, id]);
    }
  };

  const handleSelectSingle = (id: string | undefined) => {
    if (props.mode !== 'single') return;
    props.onChange(id);
    onClose();
  };

  const handleAddExternal = () => {
    if (!onCreateExternal || !trimmedQuery) return;
    const created = onCreateExternal(trimmedQuery);
    setQuery('');
    if (created) {
      if (props.mode === 'single') {
        props.onChange(created.id);
        onClose();
      } else {
        const base = props.selectedIds.filter((item) => item !== '__unassigned__');
        if (!base.includes(created.id)) {
          props.onChangeIds([...base, created.id]);
        }
      }
    }
  };

  const showUnassignedRow =
    triggerVariant === 'filter' &&
    (!trimmedQuery ||
      (isRtl ? 'غير معيّن unassigned' : 'unassigned').includes(trimmedQuery.toLowerCase()));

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
          onKeyDown={(e) => {
            if (e.key === 'Enter' && canCreateExternal && !e.nativeEvent.isComposing) {
              e.preventDefault();
              handleAddExternal();
            }
          }}
          placeholder={
            onCreateExternal
              ? isRtl
                ? 'ابحث أو اكتب اسماً لإضافته...'
                : 'Search or type a name to add...'
              : isRtl
              ? 'ابحث عن شخص...'
              : 'Search by name...'
          }
          className="w-full min-h-11 md:min-h-8 md:h-8 ps-8 pe-7 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)] focus:ring-2 focus:ring-[var(--cu-accent)]/20"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label={isRtl ? 'مسح البحث' : 'Clear search'}
            className="w-11 h-11 md:w-5 md:h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] absolute end-0 md:end-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Add external name-only collaborator */}
      {canCreateExternal && (
        <button
          type="button"
          onClick={handleAddExternal}
          className="w-full min-h-11 md:min-h-8 px-2 rounded-md border border-dashed border-[var(--cu-accent)]/60 bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-xs font-semibold flex items-center gap-2 hover:opacity-90 cursor-pointer transition-opacity text-start"
        >
          <UserPlus className="w-3.5 h-3.5 shrink-0" />
          <span dir="auto" className="truncate">
            {isRtl ? `+ إضافة "${trimmedQuery}" (بدون إيميل)` : `+ Add "${trimmedQuery}" (name only)`}
          </span>
        </button>
      )}

      <div className="max-h-60 overflow-y-auto space-y-0.5 pe-0.5">
        <div className="px-2 pt-1 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)] flex items-center justify-between">
          <span>{isRtl ? 'الأشخاص' : 'People'}</span>
          <span className="tabular-nums font-mono">{filteredOptions.length}</span>
        </div>

        {/* Unassigned option (filter mode) */}
        {showUnassignedRow && (
          <>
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
            <div className="my-1 mx-1 h-px bg-[var(--cu-border)]" role="separator" />
          </>
        )}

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
              <div
                key={person.id}
                className={cn(
                  'group/person w-full min-h-11 md:min-h-8 md:h-8 px-2 rounded-md flex items-center justify-between gap-2 text-xs hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors',
                  active
                    ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] font-semibold'
                    : 'text-[var(--cu-text-primary)]'
                )}
              >
                <button
                  type="button"
                  onClick={() =>
                    props.mode === 'single'
                      ? handleSelectSingle(person.id)
                      : handleToggleMulti(person.id)
                  }
                  className="flex-1 min-w-0 flex items-center gap-2 text-start cursor-pointer min-h-11 md:min-h-8"
                >
                  <AssigneeAvatarDot
                    id={person.id}
                    label={person.label}
                    initials={person.initials}
                    avatarUrl={person.avatarUrl}
                    isExternal={person.isExternal}
                  />
                  <span dir="auto" className="truncate">
                    {person.label}
                  </span>
                  {person.isMe && (
                    <span className="text-[9.5px] font-semibold px-1 py-0.5 rounded bg-black/5 dark:bg-white/10 text-[var(--cu-text-muted)] shrink-0">
                      {isRtl ? 'أنا' : 'Me'}
                    </span>
                  )}
                  {person.isExternal && (
                    <span className="text-[9.5px] font-semibold px-1 py-0.5 rounded bg-black/5 dark:bg-white/10 text-[var(--cu-text-muted)] shrink-0">
                      {isRtl ? 'خارجي' : 'External'}
                    </span>
                  )}
                  {typeof person.count === 'number' && (
                    <span className="text-[10.5px] font-mono tabular-nums text-[var(--cu-text-muted)]">
                      {person.count}
                    </span>
                  )}
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  {person.isExternal && onRemoveExternal && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveExternal(person.id);
                      }}
                      title={isRtl ? 'إزالة من القائمة' : 'Remove from list'}
                      aria-label={isRtl ? 'إزالة' : 'Remove'}
                      className="w-7 h-7 md:w-5 md:h-5 rounded md:opacity-0 md:group-hover/person:opacity-100 flex items-center justify-center text-[var(--cu-text-muted)] hover:text-danger-text cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                  {active && <Check className="w-3.5 h-3.5 text-[var(--cu-accent)] shrink-0" />}
                </div>
              </div>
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
              {isRtl ? 'مسح التحديد' : 'Clear assignees'}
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
      onClick={(e) => {
        e.stopPropagation();
        if (isMobile) onClose();
      }}
      className={cn(
        'min-h-11 md:min-h-7 md:h-7 px-1.5 rounded-md flex items-center gap-1.5 text-xs transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default min-w-0',
        props.mode === 'multi' && triggerVariant === 'filter' && props.selectedIds.length > 0
          ? 'border border-[var(--cu-accent)]/40 bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] font-semibold'
          : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[var(--cu-text-secondary)]',
        className
      )}
    >
      {props.mode === 'single' ? (
        selectedSingle ? (
          <>
            <AssigneeAvatarDot
              id={selectedSingle.id}
              label={selectedSingle.label}
              initials={selectedSingle.initials}
              avatarUrl={selectedSingle.avatarUrl}
              isExternal={selectedSingle.isExternal}
            />
            <span dir="auto" className="truncate max-w-[90px] text-[11px] text-[var(--cu-text-primary)]">
              {selectedSingle.label}
            </span>
          </>
        ) : (
          <span className="w-5 h-5 rounded-full border border-dashed border-[var(--cu-border-strong)] flex items-center justify-center text-[var(--cu-text-muted)] shrink-0">
            <UserRound className="w-3 h-3" />
          </span>
        )
      ) : triggerVariant === 'avatars' ? (
        selectedMultiList.length === 0 ? (
          <span className="w-5 h-5 rounded-full border border-dashed border-[var(--cu-border-strong)] flex items-center justify-center text-[var(--cu-text-muted)] shrink-0">
            <UserRound className="w-3 h-3" />
          </span>
        ) : (
          <span className="flex items-center gap-1.5 min-w-0">
            <span className="flex items-center -space-x-1.5 rtl:space-x-reverse shrink-0">
              {selectedMultiList.slice(0, 3).map((person) => (
                <AssigneeAvatarDot
                  key={person.id}
                  id={person.id}
                  label={person.label}
                  initials={person.initials}
                  avatarUrl={person.avatarUrl}
                  isExternal={person.isExternal}
                  ringClass="ring-1 ring-[var(--cu-bg-surface)]"
                />
              ))}
              {selectedMultiList.length > 3 && (
                <span className="w-5 h-5 rounded-full bg-black/70 text-white text-[9px] font-bold flex items-center justify-center ring-1 ring-[var(--cu-bg-surface)] shrink-0">
                  +{selectedMultiList.length - 3}
                </span>
              )}
            </span>
            {selectedMultiList.length <= 2 && (
              <span dir="auto" className="truncate max-w-[92px] text-[11px] text-[var(--cu-text-primary)] hidden sm:inline">
                {selectedMultiList.map((p) => p.label.split(' ')[0]).join(', ')}
              </span>
            )}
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
      onClick={(e) => {
        e.stopPropagation();
        if (isMobile) onClose();
      }}
      className={cn('cursor-pointer disabled:opacity-60 disabled:cursor-default', className)}
    >
      {renderTrigger({ open: true, label: triggerLabel, initials: selectedSingle?.initials })}
    </button>
  ) : (
    defaultTrigger
  );

  if (isMobile) {
    return (
      <>
        {triggerElement}
        <ResponsiveOverlay
          open
          onOpenChange={(next) => {
            if (!next) onClose();
          }}
          dir={dir}
          kind="details"
          title={
            triggerVariant === 'avatars'
              ? isRtl ? 'تعيين المسؤولين' : 'Assign people'
              : isRtl ? 'تصفية حسب المسؤول' : 'Assignees'
          }
          bodyClassName="py-3"
        >
          {panelBody}
        </ResponsiveOverlay>
      </>
    );
  }

  return (
    <Popover
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <PopoverTrigger asChild>{triggerElement}</PopoverTrigger>
      <PopoverContent
        ref={contentRef}
        dir={dir}
        align={align}
        data-work-popover="true"
        data-work-nested-popover="true"
        className="w-64 p-2 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg z-[var(--z-popover)]"
      >
        {panelBody}
      </PopoverContent>
    </Popover>
  );
};
