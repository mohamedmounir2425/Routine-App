import React, { useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  CalendarArrowUp,
  CalendarPlus,
  ChevronDown,
  CircleX,
  Clock3,
  Moon,
  Search,
  Sunrise,
  Sunset,
  X,
} from 'lucide-react';
import type { DayRhythmWindowId } from '../todayRhythmEngine';
import type {
  GroupedTodayTimelineModel,
  PlanGroupUnit,
  ProjectGroupUnit,
} from '../todayGroupingEngine';
import type { TodayItem } from '../todayTypes';
import type { LifeSpaceId } from '../../../types';
import { TODAY_SPACE_META } from '../todaySpaceMeta';
import { TodayItemCard } from './TodayItemCard';
import { TodayPrayerStrip } from './TodayPrayerStrip';
import { TodayWorshipRitualsBar } from './TodayWorshipRitualsBar';
import { TodayGroupCard } from './TodayGroupCard';
import { TodayGroupDetailOverlay } from './TodayGroupDetailOverlay';
import { cn } from '../../../lib/utils';

export interface TodayRhythmTimelineProps {
  ar: boolean;
  currentWindowId: DayRhythmWindowId;
  timeline: GroupedTodayTimelineModel;
  busy?: boolean;
  activeFocusedTaskId?: string | null;
  searchOpen: boolean;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  statusFilter: 'all' | 'pending' | 'completed';
  onStatusFilterChange: (s: 'all' | 'pending' | 'completed') => void;
  selectedSpace: LifeSpaceId | 'all';
  onClearFilters: () => void;
  onCloseSearch: () => void;
  onTogglePrayer: (item: TodayItem) => void;
  onCompleteAzkar: (categoryKey: 'morning' | 'evening', isCompleted: boolean) => void;
  onStartFocus?: (taskId: string) => void;
  onExecuteAction: (item: TodayItem) => void;
  onAddQuranPage: (amount: number) => void;
  onEditTask: (item: TodayItem) => void;
  onDeferTask: (taskId: string) => void;
  onRemoveFromDay: (item: TodayItem) => void;
  onRollOverOverdue: (target: 'today' | 'tomorrow') => void;
  onOpenSpacePicker: () => void;
  onOpenShutdown: () => void;
}

const WINDOW_ICON: Record<DayRhythmWindowId, React.ComponentType<{ className?: string }>> = {
  dawn: Sunrise,
  work: Briefcase,
  afternoon: Sunset,
  evening: Moon,
};

export const TodayRhythmTimeline: React.FC<TodayRhythmTimelineProps> = React.memo(({
  ar,
  currentWindowId,
  timeline,
  busy = false,
  activeFocusedTaskId,
  searchOpen,
  searchQuery,
  onSearchQueryChange,
  statusFilter,
  onStatusFilterChange,
  selectedSpace,
  onClearFilters,
  onCloseSearch,
  onTogglePrayer,
  onCompleteAzkar,
  onStartFocus,
  onExecuteAction,
  onAddQuranPage,
  onEditTask,
  onDeferTask,
  onRemoveFromDay,
  onRollOverOverdue,
  onOpenSpacePicker,
  onOpenShutdown,
}) => {
  const [expandedWindows, setExpandedWindows] = useState<Set<DayRhythmWindowId>>(
    () => new Set([currentWindowId])
  );
  const [showCompletedInWindow, setShowCompletedInWindow] = useState<Set<DayRhythmWindowId>>(
    () => new Set()
  );
  const [overdueExpanded, setOverdueExpanded] = useState(false);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const hasActiveFilter =
    searchQuery.trim().length > 0 || selectedSpace !== 'all' || statusFilter !== 'all';

  useEffect(() => {
    setExpandedWindows(new Set([currentWindowId]));
  }, [currentWindowId]);

  useEffect(() => {
    if (searchOpen) {
      const id = requestAnimationFrame(() => searchInputRef.current?.focus());
      return () => cancelAnimationFrame(id);
    }
  }, [searchOpen]);

  const toggleWindow = (id: DayRhythmWindowId) => {
    setExpandedWindows((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleShowCompleted = (id: DayRhythmWindowId) => {
    setShowCompletedInWindow((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const overdueItems = timeline.overdueItems;
  const visibleWindows = timeline.windows.filter((w) => w.totalItems > 0);
  const totalVisibleItems = timeline.totalVisibleItems;

  let activeGroup: ProjectGroupUnit | PlanGroupUnit | null = null;
  if (activeGroupId) {
    for (const w of timeline.windows) {
      const found = w.units.find(
        (u): u is ProjectGroupUnit | PlanGroupUnit =>
          u.kind !== 'single_item' && u.id === activeGroupId
      );
      if (found) {
        activeGroup = found;
        break;
      }
    }
  }

  return (
    <section aria-label={ar ? 'إيقاع يومك' : 'Your day rhythm'} className="space-y-3.5 min-w-0 font-['Tajawal']">
      {/* Progressive Disclosure: Search & Filter Bar (hidden by default) */}
      {(searchOpen || hasActiveFilter) && (
        <div className="rounded-2xl border border-border-default bg-bg-surface p-3 space-y-2.5 shadow-[var(--shadow-card)]">
          <div className="flex items-center gap-2">
            <label className="flex flex-1 min-w-0 items-center gap-2 min-h-11 rounded-xl border border-border-default bg-bg-subtle px-3 focus-within:border-space-primary">
              <Search className="size-4 text-text-muted shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder={ar ? 'ابحث في مهام اليوم...' : 'Search today…'}
                className="w-full min-w-0 bg-transparent text-xs sm:text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label={ar ? 'مسح البحث' : 'Clear search'}
                  onClick={() => onSearchQueryChange('')}
                  className="text-text-muted hover:text-text-primary cursor-pointer"
                >
                  <CircleX className="size-4" />
                </button>
              )}
            </label>
            <button
              type="button"
              onClick={() => {
                onClearFilters();
                onCloseSearch();
              }}
              aria-label={ar ? 'إغلاق البحث' : 'Close search'}
              className="min-w-11 min-h-11 grid place-items-center rounded-xl border border-border-default bg-bg-subtle text-text-muted hover:text-text-primary cursor-pointer"
            >
              <X className="size-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: ar ? 'الكل' : 'All' },
                  { id: 'pending', label: ar ? 'المتبقي' : 'Open' },
                  { id: 'completed', label: ar ? 'مكتمل' : 'Done' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={statusFilter === opt.id}
                  onClick={() => onStatusFilterChange(opt.id)}
                  className={cn(
                    'min-h-9 px-3 rounded-full border text-xs font-bold cursor-pointer transition-colors',
                    statusFilter === opt.id
                      ? 'border-space-border bg-space-soft text-space-text'
                      : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary'
                  )}
                >
                  {opt.label}
                </button>
              ))}

              {selectedSpace !== 'all' && (
                <button
                  type="button"
                  onClick={onClearFilters}
                  className={cn(
                    'min-h-9 px-3 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer',
                    TODAY_SPACE_META[selectedSpace].badgeClass
                  )}
                >
                  <span>{ar ? TODAY_SPACE_META[selectedSpace].labelAr : TODAY_SPACE_META[selectedSpace].labelEn}</span>
                  <X className="size-3" />
                </button>
              )}
            </div>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={onClearFilters}
                className="min-h-9 px-2.5 text-xs font-bold text-space-text hover:opacity-80 cursor-pointer"
              >
                {ar ? 'مسح الكل' : 'Clear all'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Worship Anchor: 1 Prayer Strip + 1 Collapsible Rituals Bar */}
      {(timeline.prayerStrip || timeline.worshipRituals) && (
        <div className="space-y-2.5">
          {timeline.prayerStrip && (
            <TodayPrayerStrip
              ar={ar}
              strip={timeline.prayerStrip}
              busy={busy}
              onTogglePrayer={onTogglePrayer}
            />
          )}
          {timeline.worshipRituals && (
            <TodayWorshipRitualsBar
              ar={ar}
              group={timeline.worshipRituals}
              busy={busy}
              forceExpanded={hasActiveFilter}
              onExecuteAction={onExecuteAction}
              onCompleteAzkar={onCompleteAzkar}
              onAddQuranPage={onAddQuranPage}
            />
          )}
        </div>
      )}

      {/* Calm Overdue Rollover Bar (Return Without Guilt — strictly non-worship items) */}
      {overdueItems.length > 0 && (
        <div className="rounded-2xl border border-warning-border/60 bg-warning-soft/55 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setOverdueExpanded((v) => !v)}
              className="flex items-center gap-2 min-h-10 text-start cursor-pointer min-w-0 flex-1"
            >
              <Clock3 className="size-4 text-warning-text shrink-0" />
              <span className="text-xs sm:text-sm font-black text-text-primary truncate">
                {ar
                  ? `لديك ${overdueItems.length} مهام من أيام سابقة`
                  : `${overdueItems.length} items from earlier`}
              </span>
              <ChevronDown
                className={cn(
                  'size-4 text-text-muted transition-transform shrink-0',
                  overdueExpanded && 'rotate-180'
                )}
              />
            </button>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onRollOverOverdue('today')}
                className="min-h-10 px-3 rounded-xl bg-bg-surface border border-border-default hover:border-space-border text-text-primary text-xs font-bold cursor-pointer"
              >
                {ar ? 'ضمها لليوم' : 'Move to today'}
              </button>
              <button
                type="button"
                onClick={() => onRollOverOverdue('tomorrow')}
                className="min-h-10 px-3 rounded-xl bg-bg-surface border border-border-default hover:border-warning-border text-text-secondary hover:text-text-primary text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <CalendarArrowUp className="size-3.5" />
                <span>{ar ? 'ترحيل لبكرة بهدوء' : 'Defer to tomorrow'}</span>
              </button>
            </div>
          </div>

          {overdueExpanded && (
            <div className="space-y-2 border-t border-warning-border/40 pt-2.5">
              {overdueItems.map((item) => (
                <TodayItemCard
                  key={item.id}
                  item={item}
                  activeFocusedTaskId={activeFocusedTaskId}
                  onStartFocus={onStartFocus}
                  onCompleteAzkar={onCompleteAzkar}
                  onExecuteAction={onExecuteAction}
                  onAddQuranPage={onAddQuranPage}
                  onEditTask={onEditTask}
                  onDeferTask={onDeferTask}
                  onRemoveFromDay={onRemoveFromDay}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4 Rhythm Windows (Zero Pagination) — suppress duplicate empty card when Hero already shows the empty-day state */}
      {totalVisibleItems === 0 ? (
        hasActiveFilter ? (
          <div className="rounded-2xl border border-dashed border-border-strong bg-bg-surface p-8 text-center space-y-3">
            <p className="text-sm font-bold text-text-primary m-0">
              {ar ? 'لا توجد بنود تطابق البحث الحالي' : 'No items match your current filter'}
            </p>
            <button
              type="button"
              onClick={onClearFilters}
              className="min-h-11 px-4 rounded-xl border border-border-default bg-bg-subtle text-xs font-bold text-text-primary cursor-pointer"
            >
              {ar ? 'مسح التصفية' : 'Clear filters'}
            </button>
          </div>
        ) : null
      ) : (
        <div className="space-y-2.5">
          {visibleWindows.map(({ meta, units, totalItems, pendingCount, completedCount }) => {
            const Icon = WINDOW_ICON[meta.id];
            const isCurrent = meta.id === currentWindowId;
            const isExpanded = hasActiveFilter ? true : expandedWindows.has(meta.id);
            const allWindowDone = pendingCount === 0 && completedCount > 0;
            const pendingUnits = units.filter((u) =>
              u.kind === 'single_item' ? !u.item.isCompleted : u.pendingCount > 0
            );
            const doneUnits = units.filter((u) =>
              u.kind === 'single_item' ? u.item.isCompleted : u.pendingCount === 0 && u.completedCount > 0
            );
            const showDone = statusFilter === 'completed' || showCompletedInWindow.has(meta.id);

            return (
              <div
                key={meta.id}
                className={cn(
                  'rounded-2xl border overflow-hidden transition-colors',
                  isCurrent
                    ? 'border-space-border bg-bg-surface shadow-[var(--shadow-card)]'
                    : 'border-border-default bg-bg-surface/85'
                )}
              >
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => toggleWindow(meta.id)}
                  className="w-full min-h-12 px-4 py-3 flex items-center justify-between gap-2 text-start cursor-pointer hover:bg-bg-subtle/60 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={cn(
                        'grid size-8 place-items-center rounded-xl shrink-0',
                        allWindowDone
                          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          : isCurrent
                            ? 'bg-space-soft text-space-text'
                            : 'bg-bg-subtle text-text-muted'
                      )}
                    >
                      <Icon className="size-4" />
                    </span>
                    <div className="min-w-0 flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-black text-text-primary truncate">
                        {ar ? meta.labelAr : meta.labelEn}
                      </span>
                      {isCurrent && !allWindowDone && (
                        <span className="rounded-full bg-space-soft text-space-text px-2 py-0.5 text-[10px] font-bold">
                          {ar ? 'الآن' : 'Now'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      dir="ltr"
                      className={cn(
                        'rounded-full px-2.5 py-0.5 text-[11px] font-mono tabular-nums font-bold',
                        allWindowDone
                          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          : 'bg-bg-subtle text-text-secondary'
                      )}
                    >
                      {completedCount}/{totalItems}
                    </span>
                    <ChevronDown
                      className={cn(
                        'size-4 text-text-muted transition-transform',
                        isExpanded && 'rotate-180'
                      )}
                    />
                  </div>
                </button>

                {isExpanded && (
                  <div className="px-3 pb-3 pt-1 space-y-2 border-t border-border-subtle">
                    {pendingUnits.map((unit) =>
                      unit.kind === 'single_item' ? (
                        <TodayItemCard
                          key={unit.id}
                          item={unit.item}
                          activeFocusedTaskId={activeFocusedTaskId}
                          onStartFocus={onStartFocus}
                          onCompleteAzkar={onCompleteAzkar}
                          onExecuteAction={onExecuteAction}
                          onAddQuranPage={onAddQuranPage}
                          onEditTask={onEditTask}
                          onDeferTask={onDeferTask}
                          onRemoveFromDay={onRemoveFromDay}
                        />
                      ) : (
                        <TodayGroupCard
                          key={unit.id}
                          ar={ar}
                          group={unit}
                          forceExpanded={hasActiveFilter}
                          activeFocusedTaskId={activeFocusedTaskId}
                          onOpenDetail={(groupId) => setActiveGroupId(groupId)}
                          onExecuteAction={onExecuteAction}
                          onStartFocus={onStartFocus}
                          onEditTask={onEditTask}
                          onDeferTask={onDeferTask}
                          onRemoveFromDay={onRemoveFromDay}
                        />
                      )
                    )}

                    {doneUnits.length > 0 && (
                      <div className="pt-1 space-y-2">
                        {statusFilter !== 'completed' && (
                          <button
                            type="button"
                            onClick={() => toggleShowCompleted(meta.id)}
                            className="w-full min-h-9 rounded-xl text-[11.5px] font-bold text-text-muted hover:text-text-primary hover:bg-bg-subtle cursor-pointer transition-colors"
                          >
                            {showDone
                              ? ar
                                ? 'إخفاء المكتملة'
                                : 'Hide completed'
                              : ar
                                ? `عرض ${doneUnits.length} مكتملة`
                                : `Show ${doneUnits.length} completed`}
                          </button>
                        )}
                        {showDone &&
                          doneUnits.map((unit) =>
                            unit.kind === 'single_item' ? (
                              <TodayItemCard
                                key={unit.id}
                                item={unit.item}
                                activeFocusedTaskId={activeFocusedTaskId}
                                onStartFocus={onStartFocus}
                                onCompleteAzkar={onCompleteAzkar}
                                onExecuteAction={onExecuteAction}
                                onAddQuranPage={onAddQuranPage}
                                onEditTask={onEditTask}
                                onDeferTask={onDeferTask}
                                onRemoveFromDay={onRemoveFromDay}
                              />
                            ) : (
                              <TodayGroupCard
                                key={unit.id}
                                ar={ar}
                                group={unit}
                                forceExpanded={hasActiveFilter}
                                activeFocusedTaskId={activeFocusedTaskId}
                                onOpenDetail={(groupId) => setActiveGroupId(groupId)}
                                onExecuteAction={onExecuteAction}
                                onStartFocus={onStartFocus}
                                onEditTask={onEditTask}
                                onDeferTask={onDeferTask}
                                onRemoveFromDay={onRemoveFromDay}
                              />
                            )
                          )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Calm Single-Entry Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <button
          type="button"
          onClick={onOpenSpacePicker}
          className="min-h-11 px-3.5 rounded-xl border border-border-default bg-bg-surface hover:border-space-border text-xs font-bold text-text-secondary hover:text-text-primary inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <CalendarPlus className="size-4" />
          <span>{ar ? 'اختيار من المساحات' : 'Pick from spaces'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenShutdown}
          className="min-h-11 px-3.5 rounded-xl border border-border-default bg-bg-surface hover:border-space-border text-xs font-bold text-text-secondary hover:text-text-primary inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <Moon className="size-4" />
          <span>{ar ? 'إغلاق اليوم بهدوء' : 'Close day calmly'}</span>
        </button>
      </div>

      {/* Live Project / Plan Group Detail Overlay */}
      <TodayGroupDetailOverlay
        ar={ar}
        group={activeGroup}
        onClose={() => setActiveGroupId(null)}
        activeFocusedTaskId={activeFocusedTaskId}
        onStartFocus={onStartFocus}
        onExecuteAction={onExecuteAction}
        onEditTask={onEditTask}
        onDeferTask={onDeferTask}
        onRemoveFromDay={onRemoveFromDay}
      />
    </section>
  );
});
TodayRhythmTimeline.displayName = 'TodayRhythmTimeline';
