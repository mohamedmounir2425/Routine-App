import React from 'react';
import { Check, MoonStar } from 'lucide-react';
import type { PrayerStripUnit } from '../todayGroupingEngine';
import type { TodayItem } from '../todayTypes';
import { cn } from '../../../lib/utils';

export interface TodayPrayerStripProps {
  ar: boolean;
  strip: PrayerStripUnit;
  busy?: boolean;
  onTogglePrayer: (item: TodayItem) => void;
}

const SHORT_NAMES: Record<string, { ar: string; en: string }> = {
  fajr: { ar: 'الفجر', en: 'Fajr' },
  dhuhr: { ar: 'الظهر', en: 'Dhuhr' },
  asr: { ar: 'العصر', en: 'Asr' },
  maghrib: { ar: 'المغرب', en: 'Maghrib' },
  isha: { ar: 'العشاء', en: 'Isha' },
};

export const TodayPrayerStrip: React.FC<TodayPrayerStripProps> = ({
  ar,
  strip,
  busy = false,
  onTogglePrayer,
}) => {
  const allDone = strip.completedCount >= strip.totalCount && strip.totalCount > 0;

  return (
    <section
      aria-label={ar ? 'الصلوات الخمس' : 'Five daily prayers'}
      className={cn(
        'rounded-2xl border p-3 sm:p-3.5 shadow-[var(--shadow-card)] font-["Tajawal"] space-y-2.5 transition-colors',
        allDone
          ? 'border-emerald-500/35 bg-bg-surface'
          : 'border-border-default bg-bg-surface'
      )}
    >
      {/* Compact Header Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="grid size-7 place-items-center rounded-lg bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 shrink-0">
            <MoonStar className="size-4" strokeWidth={2} />
          </span>
          <h3 className="text-xs sm:text-sm font-black text-text-primary m-0 truncate">
            {ar ? 'الصلوات الخمس' : 'Daily prayers'}
          </h3>
          {!allDone && strip.nextPrayerNameAr && (
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-bg-subtle border border-border-default px-2 py-0.5 text-[10.5px] font-bold text-text-secondary truncate">
              <span>{strip.nextPrayerNameAr}</span>
              {strip.nextPrayerTime && (
                <span dir="ltr" className="font-mono tabular-nums text-text-muted">
                  {strip.nextPrayerTime}
                </span>
              )}
            </span>
          )}
        </div>

        <span
          dir="ltr"
          className={cn(
            'rounded-full px-2.5 py-0.5 text-[11px] font-mono tabular-nums font-bold shrink-0',
            allDone
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              : 'bg-bg-subtle text-text-secondary'
          )}
        >
          {strip.completedCount}/{strip.totalCount}
        </span>
      </div>

      {/* 5 Direct 1-Tap Prayer Slots */}
      <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
        {strip.items.map((prayer) => {
          const short = SHORT_NAMES[prayer.sourceId] ?? {
            ar: prayer.title.replace(/^صلاة\s+/, ''),
            en: prayer.title,
          };
          const isDone = prayer.isCompleted;
          const isNow = !isDone && prayer.timeTag === 'now';
          const isOverdue = !isDone && prayer.timeTag === 'overdue';

          return (
            <button
              key={prayer.id}
              type="button"
              disabled={busy}
              aria-pressed={isDone}
              aria-label={
                ar
                  ? isDone
                    ? `إلغاء تسجيل ${prayer.title}`
                    : `تسجيل ${prayer.title}`
                  : isDone
                    ? `Unmark ${short.en}`
                    : `Mark ${short.en} done`
              }
              onClick={() => onTogglePrayer(prayer)}
              className={cn(
                'min-h-12 px-1 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-space-primary',
                isDone
                  ? 'bg-emerald-500/14 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                  : isNow
                    ? 'bg-space-soft border-space-primary/60 text-space-text ring-1 ring-space-primary/25'
                    : isOverdue
                      ? 'bg-warning-soft/75 border-warning-border text-warning-text'
                      : 'bg-bg-subtle/70 border-border-default text-text-secondary hover:border-border-strong hover:text-text-primary'
              )}
            >
              <span className="flex items-center gap-0.5 text-[11px] font-black leading-none truncate max-w-full">
                {isDone && <Check className="size-3 stroke-[2.75] shrink-0" />}
                <span>{ar ? short.ar : short.en}</span>
              </span>
              {prayer.scheduledTime && (
                <span
                  dir="ltr"
                  className={cn(
                    'text-[10px] font-mono tabular-nums leading-none',
                    isDone
                      ? 'text-emerald-700/80 dark:text-emerald-300/80'
                      : isNow
                        ? 'text-space-text/85'
                        : isOverdue
                          ? 'text-warning-text/85'
                          : 'text-text-muted'
                  )}
                >
                  {prayer.scheduledTime}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
};
