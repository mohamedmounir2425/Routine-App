import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { liveQuery } from 'dexie';
import { BedDouble, Check, Moon, Play, RotateCcw, Sunrise } from 'lucide-react';
import { db } from '../../../db/database';
import { getLocalDateString } from '../../../utils/dateUtils';
import {
  calculatePrayerTimes,
  getQuickAzkarShortcutForNow,
  getSavedLocation,
} from '../../worship/public';

interface TodayAzkarShortcutProps {
  ar: boolean;
}

export const TodayAzkarShortcut: React.FC<TodayAzkarShortcutProps> = ({ ar }) => {
  const navigate = useNavigate();
  const [doneCategories, setDoneCategories] = useState<Set<string>>(() => new Set());
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const todayStr = getLocalDateString();
    const sub = liveQuery(async () => {
      const logs = await db.azkarLogs.where('date').equals(todayStr).toArray();
      return new Set(logs.filter((l) => l.isFullyCompleted).map((l) => l.categoryKey));
    }).subscribe({
      next: (set) => setDoneCategories(set),
      error: () => {
        // ignore
      },
    });
    const timer = window.setInterval(() => setTick((t) => t + 1), 60000);
    return () => {
      sub.unsubscribe();
      window.clearInterval(timer);
    };
  }, []);

  const shortcut = useMemo(() => {
    const { city, coords } = getSavedLocation();
    const prayerTimes = calculatePrayerTimes(coords, new Date(), city.method);
    return getQuickAzkarShortcutForNow({
      prayerTimes,
      now: new Date(),
      isMorningDone: doneCategories.has('morning'),
      isEveningDone: doneCategories.has('evening'),
      isSleepingDone: doneCategories.has('sleeping'),
    });
  }, [doneCategories, tick]);

  const Icon =
    shortcut.categoryKey === 'morning'
      ? Sunrise
      : shortcut.categoryKey === 'evening'
        ? Moon
        : BedDouble;

  return (
    <section
      aria-label={ar ? 'اختصار الأذكار السريع' : 'Quick Adhkar shortcut'}
      className={`today-panel flex flex-wrap items-center justify-between gap-3 py-3 px-4 border ${
        shortcut.isDone ? 'border-warning-border' : 'border-space-border'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
            shortcut.isDone
              ? 'bg-warning-soft text-warning-text border-warning-border'
              : 'bg-space-soft text-space-text border-space-border'
          }`}
        >
          <Icon size={19} strokeWidth={1.75} />
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <strong className="text-sm font-black truncate text-text-primary">
              {ar ? shortcut.titleAr : shortcut.titleEn}
            </strong>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                shortcut.isDone
                  ? 'bg-warning-soft text-warning-text'
                  : 'bg-space-soft text-space-text'
              }`}
            >
              {shortcut.isDone && <Check size={11} strokeWidth={2.25} />}
              <span>{ar ? shortcut.badgeAr : shortcut.badgeEn}</span>
            </span>
          </div>
          <p className="today-muted text-xs m-0 mt-0.5 truncate">
            {ar ? shortcut.subtitleAr : shortcut.subtitleEn}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => navigate(`/worship/azkar?session=${shortcut.categoryKey}`)}
          className={`min-h-11 inline-flex items-center gap-1.5 px-4 rounded-xl text-xs font-black cursor-pointer transition-all active:scale-95 ${
            shortcut.isDone
              ? 'bg-warning-soft border border-warning-border text-warning-text hover:opacity-90'
              : 'bg-space-primary hover:bg-space-primary-hover text-space-primary-fg'
          }`}
        >
          {shortcut.isDone ? (
            <>
              <RotateCcw size={13} strokeWidth={1.75} />
              <span>{ar ? 'إعادة' : 'Repeat'}</span>
            </>
          ) : (
            <>
              <Play size={13} strokeWidth={1.75} />
              <span>{ar ? 'ابدأ الآن' : 'Start now'}</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => navigate('/worship/tasbeeh')}
          className="today-secondary min-h-11 px-3.5 text-xs font-bold"
        >
          {ar ? 'السبحة' : 'Tasbeeh'}
        </button>
      </div>
    </section>
  );
};
