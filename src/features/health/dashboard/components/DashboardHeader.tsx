import React from 'react';
import { Flame } from 'lucide-react';
import { StreakStats } from '../../../../db';
import { useTranslation } from '../../../../i18n';

interface Props {
  isEffectiveRestDay: boolean;
  streakStats: StreakStats;
  onNavigateStats: () => void;
}

export const DashboardHeader: React.FC<Props> = ({
  isEffectiveRestDay,
  streakStats,
  onNavigateStats,
}) => {
  const { t, language } = useTranslation();
  const currentHour = new Date().getHours();
  const greeting = currentHour < 12 
    ? t('greetingMorning') 
    : currentHour < 17 
    ? t('greetingAfternoon') 
    : t('greetingEvening');

  const streakDaysText = streakStats.currentStreak === 1
    ? t('day')
    : streakStats.currentStreak === 2
    ? t('twoDays')
    : streakStats.currentStreak <= 10
    ? t('days')
    : language === 'ar' ? 'يوماً' : 'Days';

  return (
    <div className="flex items-center justify-between gap-4 pt-1">
      <div>
        <h2 className="text-xl sm:text-2xl font-black text-text-primary font-['Tajawal'] tracking-tight">
          {greeting}
        </h2>
        <p className="text-xs text-text-muted mt-0.5">
          {isEffectiveRestDay ? t('heroRestDesc') : t('heroActiveDesc')}
        </p>
      </div>

      <div
        onClick={onNavigateStats}
        className="flex min-h-11 items-center gap-2.5 rounded-2xl border border-warning-border bg-warning-soft py-2 px-3.5 cursor-pointer hover:brightness-95 transition-all shrink-0 select-none active:scale-95"
        title={t('navStats')}
      >
        <Flame className="w-5 h-5 fill-warning-base text-warning-base" />
        <div className="text-right">
          <span className="text-xs font-black text-warning-text font-mono">
            {streakStats.currentStreak} {streakDaysText}
          </span>
          <span className="text-[10px] text-text-muted block font-medium">{t('streakConsecutive')}</span>
        </div>
      </div>
    </div>
  );
};
