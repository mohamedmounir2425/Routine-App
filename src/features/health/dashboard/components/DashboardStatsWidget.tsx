import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Flame, Clock, CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react';
import { StreakStats } from '../../../../db';
import { useTranslation } from '../../../../i18n';

interface Props {
  streakStats: StreakStats;
}

export const DashboardStatsWidget: React.FC<Props> = ({ streakStats }) => {
  const navigate = useNavigate();
  const { t, isRTL } = useTranslation();
  const ArrowIcon = isRTL ? ChevronLeft : ChevronRight;

  return (
    <div className="rounded-2xl border border-border-default bg-bg-surface shadow-[var(--shadow-card)] p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 mb-3 px-1">
        <h3 className="text-xs font-bold text-text-primary font-['Tajawal'] flex items-center gap-2">
          <span>📊</span>
          <span>{t('navStats')}</span>
        </h3>
        <button
          type="button"
          onClick={() => navigate('/health/progress')}
          className="min-h-9 px-2 text-[11px] text-space-text hover:opacity-80 font-bold flex items-center gap-1 transition-opacity cursor-pointer"
        >
          <span>{isRTL ? 'التفاصيل' : 'Details'}</span>
          <ArrowIcon className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        {/* Streak */}
        <div className="p-2.5 rounded-xl bg-bg-subtle border border-border-subtle flex flex-col items-center justify-center">
          <Flame className="w-4 h-4 text-warning-base fill-warning-base mb-1" />
          <span className="text-base font-black text-warning-text font-mono">
            {streakStats.currentStreak}
          </span>
          <span className="text-[10px] text-text-muted">{t('days')}</span>
        </div>

        {/* Workouts */}
        <div className="p-2.5 rounded-xl bg-bg-subtle border border-border-subtle flex flex-col items-center justify-center">
          <CheckCircle2 className="w-4 h-4 text-success-base mb-1" />
          <span className="text-base font-black text-success-text font-mono">
            {streakStats.totalWorkouts}
          </span>
          <span className="text-[10px] text-text-muted">{t('completed')}</span>
        </div>

        {/* Minutes */}
        <div className="p-2.5 rounded-xl bg-bg-subtle border border-border-subtle flex flex-col items-center justify-center">
          <Clock className="w-4 h-4 text-info-base mb-1" />
          <span className="text-base font-black text-info-text font-mono">
            {streakStats.totalMinutes}
          </span>
          <span className="text-[10px] text-text-muted">{t('minutes')}</span>
        </div>
      </div>
    </div>
  );
};
