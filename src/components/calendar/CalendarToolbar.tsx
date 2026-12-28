import React, { useState } from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  PanelLeft,
  Plus,
  Save,
  Search,
  SlidersHorizontal,
  Undo2,
  X,
} from 'lucide-react';
import type {
  CalendarContextLayers,
  CalendarFilterState,
  CalendarSavedFilter,
  CalendarViewConfig,
  CalendarViewMode,
} from '../../shared/calendar/calendarTypes';
import type { LifeSpaceId } from '../../types/spaces';
import type { CalendarItemType } from '../../types/tasks';
import {
  CAL_ITEM_TYPE_LIST,
  SPACE_META,
  SPACE_ORDER,
} from './calendarAdapter';
import { CalendarFilterPopover } from './CalendarFilterPopover';
import { CalendarAssigneePopover } from './CalendarAssigneePopover';

const VIEW_MODE_LABELS: Record<CalendarViewMode, string> = {
  month: 'شهر',
  week: 'أسبوع',
  '4days': '4 أيام',
  day: 'يوم',
};

interface CalendarToolbarProps {
  mode: 'space' | 'global';
  periodTitle: string;
  config: CalendarViewConfig;
  isDirty: boolean;
  unscheduledCount: number;
  backlogOpen: boolean;
  availableTags: string[];
  assigneeCounts: { all: number; me: number; unassigned: number };
  onNavigate: (direction: -1 | 1) => void;
  onGoToday: () => void;
  onChangeViewMode: (viewMode: CalendarViewMode) => void;
  onSaveView: () => void;
  onDiscardView: () => void;
  onChangeFilters: (next: CalendarFilterState) => void;
  onSaveFilter: (name: string) => void;
  onDeleteSavedFilter: (id: string) => void;
  onApplySavedFilter: (filter: CalendarSavedFilter) => void;
  onResetFilters: () => void;
  onToggleClosed: () => void;
  onOpenCustomize: () => void;
  onOpenFullCreate: (itemType?: CalendarItemType) => void;
  onToggleBacklog: () => void;
  onToggleContextLayer?: (layer: keyof CalendarContextLayers) => void;
}

export const CalendarToolbar: React.FC<CalendarToolbarProps> = ({
  mode,
  periodTitle,
  config,
  isDirty,
  unscheduledCount,
  backlogOpen,
  availableTags,
  assigneeCounts,
  onNavigate,
  onGoToday,
  onChangeViewMode,
  onSaveView,
  onDiscardView,
  onChangeFilters,
  onSaveFilter,
  onDeleteSavedFilter,
  onApplySavedFilter,
  onResetFilters,
  onToggleClosed,
  onOpenCustomize,
  onOpenFullCreate,
  onToggleBacklog,
  onToggleContextLayer,
}) => {
  const [searchOpen, setSearchOpen] = useState(Boolean(config.filters.searchQuery));

  const toggleQuickSpace = (spId: LifeSpaceId) => {
    const exists = config.filters.spaces.includes(spId);
    const nextSpaces = exists
      ? config.filters.spaces.filter((s) => s !== spId)
      : [...config.filters.spaces, spId];
    onChangeFilters({ ...config.filters, spaces: nextSpaces });
  };

  return (
    <div className="shrink-0 bg-[var(--cu-bg-surface)] border-b border-[var(--cu-border)]">
      {/* Main toolbar row */}
      <div className="min-h-[46px] px-2.5 sm:px-3 py-1.5 flex flex-wrap items-center justify-between gap-2">
        {/* Navigation cluster */}
        <div className="flex items-center gap-1.5 min-w-0">
          {/* In RTL: right chevron = previous, left chevron = next */}
          <div className="flex items-center rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] overflow-hidden shrink-0">
            <button
              type="button"
              onClick={() => onNavigate(-1)}
              aria-label="السابق"
              className="w-7 h-7 flex items-center justify-center text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate(1)}
              aria-label="التالي"
              className="w-7 h-7 flex items-center justify-center text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer border-s border-[var(--cu-border)] transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={onGoToday}
            className="h-7 px-2.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-bold text-[var(--cu-text-primary)] cursor-pointer transition-colors shrink-0"
          >
            اليوم
          </button>

          <h2 className="text-sm sm:text-[15px] font-extrabold text-[var(--cu-text-primary)] truncate px-1">
            {periodTitle}
          </h2>

          {/* View Mode Dropdown */}
          <DropdownMenu.Root modal={false} dir="rtl">
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                className="h-7 px-2.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-bold text-[var(--cu-text-primary)] flex items-center gap-1 cursor-pointer transition-colors shrink-0"
              >
                <span>{VIEW_MODE_LABELS[config.viewMode]}</span>
                <ChevronDown className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="start"
                sideOffset={5}
                className="z-[170] w-36 rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-1 font-['Tajawal']"
              >
                {(['month', 'week', '4days', 'day'] as CalendarViewMode[]).map((vm) => (
                  <DropdownMenu.Item
                    key={vm}
                    onSelect={() => onChangeViewMode(vm)}
                    className={`h-8 px-2.5 rounded-lg text-xs font-bold flex items-center justify-between cursor-pointer outline-none ${
                      config.viewMode === vm
                        ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                        : 'hover:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-primary)]'
                    }`}
                  >
                    <span>{VIEW_MODE_LABELS[vm]}</span>
                    {config.viewMode === vm && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--cu-accent)]" />
                    )}
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* ClickUp Save View Dirty Indicator */}
          {isDirty && !config.autosave && (
            <div className="flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-amber-500/50 bg-amber-500/15 shrink-0">
              <button
                type="button"
                onClick={onSaveView}
                className="h-6 px-2 rounded bg-amber-500 hover:bg-amber-600 text-slate-950 text-[10px] font-extrabold flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Save className="w-3 h-3" />
                حفظ العرض
              </button>
              <button
                type="button"
                onClick={onDiscardView}
                title="تراجع عن التغييرات"
                className="h-6 w-6 rounded hover:bg-black/10 text-amber-600 dark:text-amber-300 flex items-center justify-center cursor-pointer"
              >
                <Undo2 className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>

        {/* Actions cluster */}
        <div className="flex items-center flex-wrap gap-1.5">
          <CalendarFilterPopover
            mode={mode}
            filters={config.filters}
            savedFilters={config.savedFilters}
            availableTags={availableTags}
            onChangeFilters={onChangeFilters}
            onSaveFilter={onSaveFilter}
            onDeleteSavedFilter={onDeleteSavedFilter}
            onApplySavedFilter={onApplySavedFilter}
            onResetFilters={onResetFilters}
          />

          <button
            type="button"
            onClick={onToggleClosed}
            className={`h-7 px-2 rounded-md border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors shrink-0 ${
              config.showClosed
                ? 'border-[var(--cu-status-done)]/40 bg-[var(--cu-status-done-soft)] text-[var(--cu-status-done)]'
                : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)]'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">المكتملة</span>
          </button>

          <CalendarAssigneePopover
            assigneeMode={config.filters.assigneeMode}
            counts={assigneeCounts}
            onChange={(assigneeMode) =>
              onChangeFilters({ ...config.filters, assigneeMode })
            }
          />

          {/* Search Toggle / Inline input */}
          {searchOpen ? (
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-[var(--cu-text-muted)] absolute start-2 pointer-events-none" />
              <input
                type="text"
                value={config.filters.searchQuery}
                onChange={(e) =>
                  onChangeFilters({ ...config.filters, searchQuery: e.target.value })
                }
                placeholder="بحث..."
                autoFocus
                className="w-32 sm:w-44 h-7 ps-7 pe-6 rounded-md border border-[var(--cu-accent)] bg-[var(--cu-bg-input)] text-[11px] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  onChangeFilters({ ...config.filters, searchQuery: '' });
                  setSearchOpen(false);
                }}
                aria-label="مسح البحث"
                className="absolute end-1.5 text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="بحث"
              className="h-7 w-7 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] flex items-center justify-center cursor-pointer transition-colors shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Customize */}
          <button
            type="button"
            onClick={onOpenCustomize}
            className="h-7 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-bold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] flex items-center gap-1 cursor-pointer transition-colors shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden md:inline">تخصيص</span>
          </button>

          {/* Backlog Toggle */}
          <button
            type="button"
            onClick={onToggleBacklog}
            className={`h-7 px-2 rounded-md border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 ${
              backlogOpen
                ? 'border-[var(--cu-accent-border)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
            }`}
          >
            <PanelLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">الانتظار</span>
            {unscheduledCount > 0 && (
              <span className="min-w-4 h-4 px-1 rounded-full bg-[var(--cu-bg-column)] border border-[var(--cu-border)] text-[9px] font-mono font-bold text-[var(--cu-text-primary)] flex items-center justify-center">
                {unscheduledCount}
              </span>
            )}
          </button>

          {/* Split Add Task Button */}
          <div className="flex items-center rounded-md overflow-hidden shadow-sm shrink-0">
            <button
              type="button"
              onClick={() => onOpenFullCreate('task')}
              className="h-7 px-2.5 bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span className="hidden sm:inline">إضافة مهمة</span>
            </button>
            <DropdownMenu.Root modal={false} dir="rtl">
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  aria-label="خيارات الإضافة"
                  className="h-7 w-6 bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white border-s border-white/25 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={5}
                  className="z-[170] w-40 rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-1 font-['Tajawal']"
                >
                  {CAL_ITEM_TYPE_LIST.map((it) => {
                    const Icon = it.icon;
                    return (
                      <DropdownMenu.Item
                        key={it.key}
                        onSelect={() => onOpenFullCreate(it.key)}
                        className="h-8 px-2.5 rounded-lg text-xs font-bold flex items-center gap-2 hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer outline-none"
                      >
                        <Icon className="w-3.5 h-3.5" style={{ color: it.defaultColor }} />
                        <span>{it.labelAr}</span>
                      </DropdownMenu.Item>
                    );
                  })}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
        </div>
      </div>

      {/* Global Mode Space Quick-Filter Pills Bar */}
      {mode === 'global' && (
        <div className="px-2.5 sm:px-3 py-1.5 border-t border-[var(--cu-border)] bg-[var(--cu-bg-app)]/60 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => onChangeFilters({ ...config.filters, spaces: [] })}
            className={`h-6 px-2.5 rounded-full border text-[11px] font-bold shrink-0 cursor-pointer transition-colors ${
              config.filters.spaces.length === 0
                ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
            }`}
          >
            الكل
          </button>
          {SPACE_ORDER.map((spId) => {
            const meta = SPACE_META[spId];
            const Icon = meta.icon;
            const active = config.filters.spaces.includes(spId);
            return (
              <button
                key={spId}
                type="button"
                onClick={() => toggleQuickSpace(spId)}
                className={`h-6 px-2.5 rounded-full border text-[11px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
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
                <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: meta.color }} />
                <Icon className="w-3 h-3 shrink-0" style={{ color: meta.color }} />
                <span>{meta.labelAr}</span>
              </button>
            );
          })}

          {onToggleContextLayer && (
            <>
              <span className="w-px h-4 bg-[var(--cu-border)] mx-0.5 shrink-0" aria-hidden="true" />
              {(
                [
                  { key: 'prayers' as const, label: '🕌 الصلاة', color: '#10b981' },
                  { key: 'workouts' as const, label: '🏋️ التمارين', color: '#14b8a6' },
                  { key: 'milestones' as const, label: '🎯 المعالم', color: '#6366f1' },
                ]
              ).map((layer) => {
                const active = Boolean(config.contextLayers?.[layer.key]);
                return (
                  <button
                    key={layer.key}
                    type="button"
                    onClick={() => onToggleContextLayer(layer.key)}
                    className={`h-6 px-2.5 rounded-full border text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'text-[var(--cu-text-primary)]'
                        : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)]'
                    }`}
                    style={
                      active
                        ? {
                            backgroundColor: `color-mix(in srgb, ${layer.color} 16%, transparent)`,
                            borderColor: layer.color,
                          }
                        : undefined
                    }
                  >
                    <span>{layer.label}</span>
                  </button>
                );
              })}
            </>
          )}
        </div>
      )}
    </div>
  );
};
