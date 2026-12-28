import React, { useMemo, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Check, Search, User, UserX, Users } from 'lucide-react';
import type { CalendarFilterState } from '../../shared/calendar/calendarTypes';

interface CalendarAssigneePopoverProps {
  assigneeMode: CalendarFilterState['assigneeMode'];
  counts: { all: number; me: number; unassigned: number };
  onChange: (mode: CalendarFilterState['assigneeMode']) => void;
}

export const CalendarAssigneePopover: React.FC<CalendarAssigneePopoverProps> = ({
  assigneeMode,
  counts,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const options = useMemo(
    () => [
      { key: 'all' as const, label: 'الكل', sub: 'جميع المهام', count: counts.all, icon: Users },
      { key: 'me' as const, label: 'أنا (Me)', sub: 'مهامي الشخصية والمسندة لي', count: counts.me, icon: User },
      { key: 'unassigned' as const, label: 'غير معيّن', sub: 'مهام بدون مسؤول', count: counts.unassigned, icon: UserX },
    ],
    [counts]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) => opt.label.toLowerCase().includes(q) || opt.sub.toLowerCase().includes(q)
    );
  }, [options, query]);

  const active = assigneeMode !== 'all';

  return (
    <Popover.Root modal={false} open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className={`h-7 px-2.5 rounded-md border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 ${
            active
              ? 'border-[var(--cu-accent-border)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
              : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)]'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">
            {assigneeMode === 'me'
              ? 'أنا'
              : assigneeMode === 'unassigned'
              ? 'غير معيّن'
              : 'المسؤول'}
          </span>
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          dir="rtl"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className="z-[160] w-64 rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-2.5 font-['Tajawal']"
        >
          <div className="relative mb-2">
            <Search className="w-3.5 h-3.5 text-[var(--cu-text-muted)] absolute start-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="بحث عن مسؤول..."
              className="w-full h-7 ps-7 pe-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[11px] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)]"
            />
          </div>

          <div className="flex flex-col gap-0.5">
            {filtered.map((opt) => {
              const Icon = opt.icon;
              const isSelected = assigneeMode === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    onChange(opt.key);
                    setOpen(false);
                  }}
                  className={`w-full px-2 py-1.5 rounded-lg flex items-center justify-between gap-2 text-start cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                      : 'hover:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-primary)]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-[var(--cu-bg-column)] border border-[var(--cu-border)] flex items-center justify-center shrink-0">
                      <Icon className="w-3 h-3" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold truncate">{opt.label}</div>
                      <div className="text-[10px] text-[var(--cu-text-muted)] truncate">{opt.sub}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] font-mono text-[var(--cu-text-muted)] bg-[var(--cu-bg-column)] px-1.5 py-0.5 rounded">
                      {opt.count}
                    </span>
                    {isSelected && <Check className="w-3.5 h-3.5" />}
                  </div>
                </button>
              );
            })}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
};
