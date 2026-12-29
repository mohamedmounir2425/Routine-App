import React, { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Bookmark, Filter, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import type {
  CalendarFilterState,
  CalendarSavedFilter,
} from '../../shared/calendar/calendarTypes';
import type { LifeSpaceId } from '../../types/spaces';
import type {
  CalendarItemType,
  TaskPriority,
  TaskStatus,
} from '../../types/tasks';
import {
  CAL_ITEM_TYPE_LIST,
  CAL_PRIORITY_LIST,
  CAL_STATUS_LIST,
  SPACE_META,
  SPACE_ORDER,
  countActiveCalendarFilters,
} from './calendarAdapter';

interface CalendarFilterPopoverProps {
  mode: 'space' | 'global';
  filters: CalendarFilterState;
  savedFilters: CalendarSavedFilter[];
  availableTags: string[];
  onChangeFilters: (next: CalendarFilterState) => void;
  onSaveFilter: (name: string) => void;
  onDeleteSavedFilter: (id: string) => void;
  onApplySavedFilter: (filter: CalendarSavedFilter) => void;
  onResetFilters: () => void;
  trigger?: React.ReactNode;
  popoverSide?: 'top' | 'bottom';
  popoverAlign?: 'start' | 'center' | 'end';
}

function toggleInArray<T>(arr: T[], value: T): T[] {
  return arr.includes(value) ? arr.filter((item) => item !== value) : [...arr, value];
}

export interface CalendarFilterBodyProps {
  mode: 'space' | 'global';
  filters: CalendarFilterState;
  savedFilters: CalendarSavedFilter[];
  availableTags: string[];
  onChangeFilters: (next: CalendarFilterState) => void;
  onSaveFilter: (name: string) => void;
  onDeleteSavedFilter: (id: string) => void;
  onApplySavedFilter: (filter: CalendarSavedFilter) => void;
  onResetFilters: () => void;
  showHeader?: boolean;
  headerClose?: React.ReactNode;
}

export const CalendarFilterBody: React.FC<CalendarFilterBodyProps> = ({
  mode,
  filters,
  savedFilters,
  availableTags,
  onChangeFilters,
  onSaveFilter,
  onDeleteSavedFilter,
  onApplySavedFilter,
  onResetFilters,
  showHeader = false,
  headerClose,
}) => {
  const [savingName, setSavingName] = useState('');
  const [showSaveInput, setShowSaveInput] = useState(false);
  const activeCount = countActiveCalendarFilters(filters);

  const handleSave = () => {
    const trimmed = savingName.trim();
    if (!trimmed) return;
    onSaveFilter(trimmed);
    setSavingName('');
    setShowSaveInput(false);
  };

  return (
    <div dir="rtl" className="font-['Tajawal']">
      {showHeader && (
        <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-[var(--cu-border)]">
          <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-[var(--cu-accent)]" />
            <span className="text-xs font-extrabold">تصفية التقويم</span>
          </div>
          <div className="flex items-center gap-1">
            {activeCount > 0 && (
              <button
                type="button"
                onClick={onResetFilters}
                className="min-h-8 sm:min-h-6 px-2 rounded-md text-[10.5px] font-bold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                مسح
              </button>
            )}
            {headerClose}
          </div>
        </div>
      )}

      {!showHeader && activeCount > 0 && (
        <div className="flex justify-end mb-2">
          <button
            type="button"
            onClick={onResetFilters}
            className="min-h-9 px-2.5 rounded-md border border-[var(--cu-border)] text-[11px] font-bold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            مسح الفلاتر
          </button>
        </div>
      )}

      {/* Saved Filters */}
      <div className="mb-3">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[10.5px] font-bold text-[var(--cu-text-muted)] flex items-center gap-1">
            <Bookmark className="w-3 h-3" />
            الفلاتر المحفوظة
          </span>
          <button
            type="button"
            onClick={() => setShowSaveInput((v) => !v)}
            className="min-h-8 sm:min-h-6 text-[10.5px] font-bold text-[var(--cu-accent)] hover:underline flex items-center gap-0.5 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            حفظ الفلتر الحالي
          </button>
        </div>

        {showSaveInput && (
          <div className="flex items-center gap-1.5 mb-2">
            <input
              type="text"
              dir="auto"
              value={savingName}
              onChange={(e) => setSavingName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSave();
              }}
              placeholder="اسم الفلتر (مثلاً: عمل عاجل)"
              autoFocus
              className="flex-1 min-h-9 sm:min-h-7 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[11px] text-[var(--cu-text-primary)] focus:outline-none focus:border-[var(--cu-accent)]"
            />
            <button
              type="button"
              onClick={handleSave}
              className="min-h-9 sm:min-h-7 px-2.5 rounded-md bg-[var(--cu-accent)] text-white text-on-accent text-[11px] font-bold cursor-pointer hover:bg-[var(--cu-accent-hover)]"
            >
              حفظ
            </button>
          </div>
        )}

        {savedFilters.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {savedFilters.map((sf) => (
              <div
                key={sf.id}
                className="flex items-center gap-1 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:border-[var(--cu-accent-border)] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => onApplySavedFilter(sf)}
                  className="min-h-11 sm:min-h-6 px-2.5 py-1 text-[10.5px] font-bold text-[var(--cu-text-primary)] hover:text-[var(--cu-accent)] cursor-pointer"
                >
                  <span dir="auto">{sf.name}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteSavedFilter(sf.id)}
                  title="حذف الفلتر"
                  aria-label="حذف الفلتر"
                  className="min-w-11 min-h-11 sm:min-w-6 sm:min-h-6 px-1.5 text-[var(--cu-text-muted)] hover:text-rose-500 cursor-pointer flex items-center justify-center"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          !showSaveInput && (
            <p className="text-[10.5px] text-[var(--cu-text-muted)]">لا توجد فلاتر محفوظة بعد.</p>
          )
        )}
      </div>

      {/* Spaces (Global Mode only) */}
      {mode === 'global' && (
        <div className="mb-3">
          <div className="text-[10.5px] font-bold text-[var(--cu-text-muted)] mb-1.5">المساحات</div>
          <div className="flex flex-wrap gap-1.5">
            {SPACE_ORDER.map((spId: LifeSpaceId) => {
              const meta = SPACE_META[spId];
              const active = filters.spaces.includes(spId);
              return (
                <button
                  key={spId}
                  type="button"
                  onClick={() =>
                    onChangeFilters({
                      ...filters,
                      spaces: toggleInArray(filters.spaces, spId),
                    })
                  }
                  className={`min-h-9 sm:min-h-6 px-2.5 rounded-md border text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                    active
                      ? 'text-[var(--cu-text-primary)]'
                      : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                  }`}
                  style={
                    active
                      ? { backgroundColor: meta.softBg, borderColor: meta.color }
                      : undefined
                  }
                >
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: meta.color }} />
                  <span>{meta.labelAr}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Statuses */}
      <div className="mb-3">
        <div className="text-[10.5px] font-bold text-[var(--cu-text-muted)] mb-1.5">الحالة</div>
        <div className="flex flex-wrap gap-1.5">
          {CAL_STATUS_LIST.map((st) => {
            const active = filters.statuses.includes(st.key);
            return (
              <button
                key={st.key}
                type="button"
                onClick={() =>
                  onChangeFilters({
                    ...filters,
                    statuses: toggleInArray<TaskStatus>(filters.statuses, st.key),
                  })
                }
                className={`min-h-9 sm:min-h-6 px-2.5 rounded-md border text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                  active
                    ? 'text-[var(--cu-text-primary)]'
                    : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                }`}
                style={
                  active
                    ? { backgroundColor: st.softBg, borderColor: st.color }
                    : undefined
                }
              >
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: st.color }} />
                <span>{st.labelAr}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Priorities */}
      <div className="mb-3">
        <div className="text-[10.5px] font-bold text-[var(--cu-text-muted)] mb-1.5">الأولوية</div>
        <div className="flex flex-wrap gap-1.5">
          {CAL_PRIORITY_LIST.map((pr) => {
            const active = filters.priorities.includes(pr.key);
            return (
              <button
                key={pr.key}
                type="button"
                onClick={() =>
                  onChangeFilters({
                    ...filters,
                    priorities: toggleInArray<TaskPriority>(filters.priorities, pr.key),
                  })
                }
                className={`min-h-9 sm:min-h-6 px-2.5 rounded-md border text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                  active
                    ? 'text-[var(--cu-text-primary)]'
                    : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                }`}
                style={
                  active
                    ? { backgroundColor: pr.softBg, borderColor: pr.color }
                    : undefined
                }
              >
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: pr.color }} />
                <span>{pr.labelAr}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Item Types */}
      <div className="mb-3">
        <div className="text-[10.5px] font-bold text-[var(--cu-text-muted)] mb-1.5">النوع</div>
        <div className="flex flex-wrap gap-1.5">
          {CAL_ITEM_TYPE_LIST.map((it) => {
            const Icon = it.icon;
            const active = filters.itemTypes.includes(it.key);
            return (
              <button
                key={it.key}
                type="button"
                onClick={() =>
                  onChangeFilters({
                    ...filters,
                    itemTypes: toggleInArray<CalendarItemType>(filters.itemTypes, it.key),
                  })
                }
                className={`min-h-9 sm:min-h-6 px-2.5 rounded-md border text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                  active
                    ? 'border-[var(--cu-accent-border)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                    : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{it.labelAr}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tags */}
      {availableTags.length > 0 && (
        <div className="mb-3">
          <div className="text-[10.5px] font-bold text-[var(--cu-text-muted)] mb-1.5">الوسوم (Tags)</div>
          <div className="flex flex-wrap gap-1.5">
            {availableTags.map((tag) => {
              const active = filters.tags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() =>
                    onChangeFilters({
                      ...filters,
                      tags: toggleInArray(filters.tags, tag),
                    })
                  }
                  className={`min-h-9 sm:min-h-6 px-2.5 rounded-md border text-[10.5px] font-bold cursor-pointer transition-colors ${
                    active
                      ? 'border-[var(--cu-accent-border)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                      : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                  }`}
                >
                  #{tag}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Show Archived toggle */}
      <label className="flex items-center justify-between min-h-11 sm:min-h-8 pt-2 border-t border-[var(--cu-border)] text-xs font-semibold cursor-pointer">
        <span>إظهار المهام المؤرشفة</span>
        <input
          type="checkbox"
          checked={filters.showArchived}
          onChange={(e) =>
            onChangeFilters({ ...filters, showArchived: e.target.checked })
          }
          className="accent-[var(--cu-accent)] w-4 h-4 cursor-pointer"
        />
      </label>
    </div>
  );
};

export const CalendarFilterPopover: React.FC<CalendarFilterPopoverProps> = ({
  mode,
  filters,
  savedFilters,
  availableTags,
  onChangeFilters,
  onSaveFilter,
  onDeleteSavedFilter,
  onApplySavedFilter,
  onResetFilters,
  trigger,
  popoverSide = 'bottom',
  popoverAlign = 'start',
}) => {
  const [open, setOpen] = useState(false);
  const activeCount = countActiveCalendarFilters(filters);

  return (
    <Popover.Root modal={false} open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        {trigger ?? (
          <button
            type="button"
            className={`h-7 px-2.5 rounded-md border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 ${
              activeCount > 0
                ? 'border-[var(--cu-accent-border)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)]'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>فلترة</span>
            {activeCount > 0 && (
              <span className="min-w-4 h-4 px-1 rounded-full bg-[var(--cu-accent)] text-[var(--space-primary-fg,#ffffff)] text-[10px] font-bold flex items-center justify-center leading-none">
                {activeCount}
              </span>
            )}
          </button>
        )}
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          dir="rtl"
          side={popoverSide}
          align={popoverAlign}
          sideOffset={6}
          collisionPadding={12}
          className="z-[var(--z-popover)] w-[min(360px,calc(100vw-24px))] max-h-[75vh] overflow-y-auto rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-3 font-['Tajawal']"
        >
          <CalendarFilterBody
            mode={mode}
            filters={filters}
            savedFilters={savedFilters}
            availableTags={availableTags}
            onChangeFilters={onChangeFilters}
            onSaveFilter={onSaveFilter}
            onDeleteSavedFilter={onDeleteSavedFilter}
            onApplySavedFilter={onApplySavedFilter}
            onResetFilters={onResetFilters}
            showHeader
            headerClose={
              <Popover.Close asChild>
                <button
                  type="button"
                  aria-label="إغلاق"
                  className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </Popover.Close>
            }
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
};
