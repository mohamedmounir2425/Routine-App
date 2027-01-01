import React from 'react';
import {
  Activity,
  CalendarCheck2,
  Check,
  Clock3,
  Plus,
  Search,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import type { PostureBreakStatus } from '../todayRhythmEngine';
import { cn } from '../../../lib/utils';

export interface TodayHeaderProps {
  ar: boolean;
  totalCount: number;
  completedCount: number;
  nextPrayerLabel?: string;
  nextPrayerTime?: string;
  postureBreak: PostureBreakStatus;
  onAckPostureBreak: () => void;
  onOpenDeskBreak?: () => void;
  searchOpen: boolean;
  onToggleSearch: () => void;
  onOpenPlanDay: () => void;
  onOpenQuickAdd: () => void;
  onOpenPreferences: () => void;
}

export const TodayHeader: React.FC<TodayHeaderProps> = React.memo(({
  ar,
  totalCount,
  completedCount,
  nextPrayerLabel,
  nextPrayerTime,
  postureBreak,
  onAckPostureBreak,
  onOpenDeskBreak,
  searchOpen,
  onToggleSearch,
  onOpenPlanDay,
  onOpenQuickAdd,
  onOpenPreferences,
}) => {
  const dateLabel = new Intl.DateTimeFormat(ar ? 'ar-EG' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());

  return (
    <header className="border-b border-border-subtle pb-3 space-y-2.5 font-['Tajawal']">
      {/* Row 1: Compact 1-line bar */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <div className="flex items-center gap-1.5 min-w-0">
            <Sun className="size-4 text-space-text shrink-0" strokeWidth={1.9} />
            <h1 className="text-sm sm:text-base font-black text-text-primary truncate m-0">
              {dateLabel}
            </h1>
          </div>

          {nextPrayerLabel && nextPrayerTime && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
              <Clock3 className="size-3 shrink-0" strokeWidth={2} />
              <span>{nextPrayerLabel}</span>
              <span dir="ltr" className="font-mono tabular-nums">
                {nextPrayerTime}
              </span>
            </span>
          )}

          {totalCount > 0 && (
            <span
              dir="ltr"
              className="hidden sm:inline-flex items-center rounded-full border border-border-default bg-bg-subtle px-2 py-0.5 text-[11px] font-mono tabular-nums font-bold text-text-secondary shrink-0"
            >
              {completedCount}/{totalCount}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Desktop Posture/Movement Break Pill (work hours only) */}
          {postureBreak.visible && (
            <div
              className={cn(
                'hidden md:inline-flex items-center gap-2 rounded-full border ps-3 pe-1 py-1 text-[11px] font-bold transition-colors',
                postureBreak.isDue
                  ? 'border-warning-border bg-warning-soft text-warning-text'
                  : 'border-border-default bg-bg-subtle text-text-secondary'
              )}
            >
              <Activity className="size-3.5 shrink-0" strokeWidth={2} />
              <span>
                {ar ? 'حركة' : 'Move'}{' '}
                <span dir="ltr" className="font-mono tabular-nums">
                  {postureBreak.todayCount}/{postureBreak.dailyTarget}
                </span>
                {' · '}
                <span dir="ltr" className="font-mono tabular-nums">
                  {postureBreak.minutesSince}m
                </span>
              </span>
              {onOpenDeskBreak && (
                <button
                  type="button"
                  onClick={onOpenDeskBreak}
                  className="min-h-8 px-2.5 rounded-full bg-bg-surface border border-border-default hover:border-space-border hover:text-space-text text-[11px] font-bold cursor-pointer transition-colors"
                >
                  {ar ? 'تمدد 60 ث' : '60s stretch'}
                </button>
              )}
              <button
                type="button"
                onClick={onAckPostureBreak}
                className="min-h-8 px-2.5 rounded-full bg-bg-surface border border-border-default hover:border-success-border hover:text-success-text text-[11px] font-black inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Check className="size-3 stroke-[2.5]" />
                <span>{ar ? 'قمت' : 'Done'}</span>
              </button>
            </div>
          )}

          <button
            type="button"
            aria-label={ar ? 'البحث والتصفية' : 'Search and filter'}
            aria-expanded={searchOpen}
            onClick={onToggleSearch}
            className={cn(
              'grid min-w-11 min-h-11 place-items-center rounded-xl border transition-colors cursor-pointer',
              searchOpen
                ? 'border-space-border bg-space-soft text-space-text'
                : 'border-border-default bg-bg-subtle text-text-secondary hover:text-text-primary'
            )}
          >
            <Search className="size-4" strokeWidth={1.9} />
          </button>

          <button
            type="button"
            aria-label={ar ? 'ترتيب اليوم' : 'Plan my day'}
            title={ar ? 'ترتيب اليوم' : 'Plan my day'}
            onClick={onOpenPlanDay}
            className="grid min-w-11 min-h-11 place-items-center rounded-xl border border-border-default bg-bg-subtle text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
          >
            <CalendarCheck2 className="size-4" strokeWidth={1.9} />
          </button>

          <button
            type="button"
            aria-label={ar ? 'تخصيص اليوم' : 'Customize Today'}
            title={ar ? 'تخصيص اليوم' : 'Customize Today'}
            onClick={onOpenPreferences}
            className="grid min-w-11 min-h-11 place-items-center rounded-xl border border-border-default bg-bg-subtle text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="size-4" strokeWidth={1.9} />
          </button>

          <button
            type="button"
            onClick={onOpenQuickAdd}
            aria-label={ar ? 'إضافة إلى يومك' : 'Add to your day'}
            className="min-h-11 min-w-11 sm:px-3.5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <Plus className="size-4" strokeWidth={2.2} />
            <span className="hidden sm:inline">{ar ? 'إضافة' : 'Add'}</span>
          </button>
        </div>
      </div>

      {/* Row 2 (Mobile only): conditional slim Posture/Movement Break pill during work hours */}
      {postureBreak.visible && (
        <div
          className={cn(
            'md:hidden flex items-center justify-between gap-2 rounded-2xl border ps-3.5 pe-1.5 py-1 text-xs font-bold',
            postureBreak.isDue
              ? 'border-warning-border bg-warning-soft text-warning-text'
              : 'border-border-default bg-bg-subtle text-text-secondary'
          )}
        >
          <span className="inline-flex items-center gap-2 min-w-0 truncate">
            <Activity className="size-4 shrink-0" strokeWidth={2} />
            <span className="truncate">
              {ar ? 'حركة' : 'Move'}{' '}
              <span dir="ltr" className="font-mono tabular-nums">
                {postureBreak.todayCount}/{postureBreak.dailyTarget}
              </span>
              {' · '}
              <span dir="ltr" className="font-mono tabular-nums">
                {postureBreak.minutesSince} {ar ? 'د' : 'min'}
              </span>
            </span>
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenDeskBreak && (
              <button
                type="button"
                onClick={onOpenDeskBreak}
                className="min-h-11 px-3 rounded-xl bg-bg-surface border border-border-default text-text-secondary text-xs font-bold shrink-0 cursor-pointer"
              >
                {ar ? 'تمدد' : 'Stretch'}
              </button>
            )}
            <button
              type="button"
              onClick={onAckPostureBreak}
              className="min-h-11 px-3.5 rounded-xl bg-bg-surface border border-border-default text-text-primary text-xs font-black inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <Check className="size-3.5 stroke-[2.5]" />
              <span>{ar ? 'قمت' : 'Done'}</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
});
TodayHeader.displayName = 'TodayHeader';
