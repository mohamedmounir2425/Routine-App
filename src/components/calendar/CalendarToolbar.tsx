import React, { useState } from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  Calendar,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  ListTodo,
  PanelLeft,
  Plus,
  Save,
  Search,
  SlidersHorizontal,
  Undo2,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';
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
  schedule: 'جدول',
};

const VIEW_MODE_ICONS: Record<CalendarViewMode, LucideIcon> = {
  month: CalendarDays,
  week: CalendarRange,
  '4days': Calendar,
  day: Clock,
  schedule: ListTodo,
};

const ALL_VIEW_MODES: CalendarViewMode[] = ['day', 'week', '4days', 'month', 'schedule'];

interface CalendarToolbarProps {
  mode: 'space' | 'global';
  periodTitle: string;
  config: CalendarViewConfig;
  isDirty: boolean;
  readOnly?: boolean;
  toolbarExtra?: React.ReactNode;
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
  readOnly = false,
  toolbarExtra,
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
  const isMobile = useIsMobile(768);
  const [searchOpen, setSearchOpen] = useState(Boolean(config.filters.searchQuery));
  const ActiveViewIcon = VIEW_MODE_ICONS[config.viewMode] ?? CalendarDays;

  const toggleQuickSpace = (spId: LifeSpaceId) => {
    const exists = config.filters.spaces.includes(spId);
    const nextSpaces = exists
      ? config.filters.spaces.filter((s) => s !== spId)
      : [...config.filters.spaces, spId];
    onChangeFilters({ ...config.filters, spaces: nextSpaces });
  };

  const viewSwitcherItems = (isMobile
    ? (['day', 'week', 'month', 'schedule'] as CalendarViewMode[])
    : ALL_VIEW_MODES);

  return (
    <div className="shrink-0 bg-[var(--cu-bg-surface)] border-b border-[var(--cu-border)]">
      {isMobile ? (
        <>
          {/* Compact 1-row ClickUp Mobile Header */}
          <div className="h-12 px-2.5 flex items-center justify-between gap-2">
            {/* Start side: Prev/Next arrows + Month & Year Title */}
            <div className="flex items-center gap-1 min-w-0">
              <div className="flex items-center rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)] overflow-hidden shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate(-1)}
                  aria-label="السابق"
                  className="w-7 h-7 flex items-center justify-center text-[var(--cu-text-secondary)] active:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(1)}
                  aria-label="التالي"
                  className="w-7 h-7 flex items-center justify-center text-[var(--cu-text-secondary)] active:bg-[var(--cu-bg-surface-hover)] cursor-pointer border-s border-[var(--cu-border)] transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
              <h2 className="text-sm font-extrabold text-[var(--cu-text-primary)] truncate px-1">
                {periodTitle}
              </h2>
            </div>

            {/* End side: View Switcher dropdown + Today text button */}
            <div className="flex items-center gap-1.5 shrink-0">
              <DropdownMenu.Root modal={false} dir="rtl">
                <DropdownMenu.Trigger asChild>
                  <button
                    type="button"
                    className="h-8 px-2 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[11px] font-bold text-[var(--cu-text-primary)] flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                  >
                    <ActiveViewIcon className="w-3.5 h-3.5 text-[var(--cu-accent)]" />
                    <span>{VIEW_MODE_LABELS[config.viewMode]}</span>
                    <ChevronDown className="w-3 h-3 text-[var(--cu-text-muted)]" />
                  </button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    align="end"
                    sideOffset={5}
                    className="z-[170] w-40 rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-1 font-['Tajawal']"
                  >
                    {viewSwitcherItems.map((vm) => {
                      const Icon = VIEW_MODE_ICONS[vm];
                      const active = config.viewMode === vm;
                      return (
                        <DropdownMenu.Item
                          key={vm}
                          onSelect={() => onChangeViewMode(vm)}
                          className={`h-9 px-2.5 rounded-lg text-xs font-bold flex items-center justify-between gap-2 cursor-pointer outline-none ${
                            active
                              ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                              : 'hover:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-primary)]'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <Icon
                              className={`w-3.5 h-3.5 ${
                                active ? 'text-[var(--cu-accent)]' : 'text-[var(--cu-text-muted)]'
                              }`}
                            />
                            <span>{VIEW_MODE_LABELS[vm]}</span>
                          </span>
                          {active && (
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--cu-accent)]" />
                          )}
                        </DropdownMenu.Item>
                      );
                    })}
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>

              <button
                type="button"
                onClick={onGoToday}
                className="h-8 px-2 rounded-lg text-xs font-extrabold text-[var(--cu-accent)] active:bg-[var(--cu-accent-soft)] cursor-pointer transition-colors shrink-0"
              >
                اليوم
              </button>
            </div>
          </div>

          {/* Slim mobile toolbarExtra strip (e.g., Shared Tasks toggle) */}
          {toolbarExtra && (
            <div className="px-2.5 py-1 border-t border-[var(--cu-border)] bg-[var(--cu-bg-app)]/50 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {toolbarExtra}
            </div>
          )}

          {/* Slim Save/Discard bar when dirty & autosave disabled */}
          {isDirty && !config.autosave && (
            <div className="px-2.5 py-1 border-t border-amber-500/40 bg-amber-500/12 flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-bold text-amber-700 dark:text-amber-300 truncate">
                تغييرات غير محفوظة في العرض
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={onDiscardView}
                  className="h-6 px-2 rounded-md text-[10px] font-bold text-amber-700 dark:text-amber-300 hover:bg-black/10 flex items-center gap-1 cursor-pointer"
                >
                  <Undo2 className="w-3 h-3" />
                  تراجع
                </button>
                <button
                  type="button"
                  onClick={onSaveView}
                  className="h-6 px-2.5 rounded-md bg-amber-500 hover:bg-amber-600 text-slate-950 text-[10px] font-extrabold flex items-center gap-1 cursor-pointer"
                >
                  <Save className="w-3 h-3" />
                  حفظ
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        /* Main desktop toolbar row */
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
                className="h-7 px-2.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-bold text-[var(--cu-text-primary)] flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
              >
                <ActiveViewIcon className="w-3.5 h-3.5 text-[var(--cu-accent)]" />
                <span>{VIEW_MODE_LABELS[config.viewMode]}</span>
                <ChevronDown className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="start"
                sideOffset={5}
                className="z-[170] w-40 rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-1 font-['Tajawal']"
              >
                {ALL_VIEW_MODES.map((vm) => {
                  const Icon = VIEW_MODE_ICONS[vm];
                  const active = config.viewMode === vm;
                  return (
                    <DropdownMenu.Item
                      key={vm}
                      onSelect={() => onChangeViewMode(vm)}
                      className={`h-8 px-2.5 rounded-lg text-xs font-bold flex items-center justify-between gap-2 cursor-pointer outline-none ${
                        active
                          ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                          : 'hover:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-primary)]'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <Icon
                          className={`w-3.5 h-3.5 ${
                            active ? 'text-[var(--cu-accent)]' : 'text-[var(--cu-text-muted)]'
                          }`}
                        />
                        <span>{VIEW_MODE_LABELS[vm]}</span>
                      </span>
                      {active && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--cu-accent)]" />
                      )}
                    </DropdownMenu.Item>
                  );
                })}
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

          {/* Optional External Extra Control (e.g., Shared Tasks toggle) */}
          {toolbarExtra}

          {/* Backlog Toggle */}
          {!readOnly && (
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
          )}

          {/* Split Add Task Button */}
          {!readOnly && (
            <div className="flex items-center rounded-md overflow-hidden shadow-sm shrink-0">
              <button
                type="button"
                onClick={() => onOpenFullCreate('task')}
                className="h-7 px-2.5 bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-[var(--space-primary-fg,#ffffff)] text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span className="hidden sm:inline">إضافة مهمة</span>
              </button>
              <DropdownMenu.Root modal={false} dir="rtl">
                <DropdownMenu.Trigger asChild>
                  <button
                    type="button"
                    aria-label="خيارات الإضافة"
                    className="h-7 w-6 bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-[var(--space-primary-fg,#ffffff)] border-s border-current/25 flex items-center justify-center cursor-pointer transition-colors"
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
          )}
        </div>
      </div>
      )}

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
