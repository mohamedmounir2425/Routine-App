import React from 'react';
import { Play, Clock } from 'lucide-react';
import { Routine, Exercise } from '../../../../types';
import { TodayPlanStatus, StreakStats } from '../../../../db';
import { useTranslation } from '../../../../i18n';

interface Props {
  routine: Routine;
  planStatus: TodayPlanStatus | null;
  streakStats: StreakStats;
  exercises: Exercise[];
  onStartRoutine: (routine: Routine) => void;
}

export const TodayHeroCard: React.FC<Props> = ({
  routine,
  planStatus,
  streakStats,
  exercises,
  onStartRoutine,
}) => {
  const { t, language } = useTranslation();

  return (
    <div className="rounded-2xl border border-border-default bg-bg-surface p-5 sm:p-7 shadow-[var(--shadow-card)] overflow-hidden relative">
      <div className="absolute top-0 right-0 w-80 h-80 bg-space-soft rounded-full blur-3xl opacity-60 pointer-events-none" />

      <div className="relative z-10 space-y-4">
        {/* Top Badges */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            {planStatus?.weekNumber && planStatus.sessionCode ? (
              <span className="px-2.5 py-1 rounded-xl bg-space-soft border border-space-border text-space-text text-xs font-black font-['Tajawal']">
                {language === 'ar'
                  ? `الأسبوع ${planStatus.weekNumber} • الجلسة ${planStatus.sessionCode}`
                  : `Week ${planStatus.weekNumber} • Session ${planStatus.sessionCode}`}
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-xl bg-space-soft border border-space-border text-space-text text-xs font-bold">
                {t('todayWorkout')}
              </span>
            )}
            <span className="text-xs text-text-muted font-medium">
              {routine.tag}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-xl bg-bg-subtle border border-border-subtle text-xs font-semibold text-text-secondary flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-space-text" />
              <span>{routine.totalEstimatedMinutes} {t('minutes')}</span>
            </span>
            <span className="px-2.5 py-1 rounded-xl bg-bg-subtle border border-border-subtle text-xs font-semibold text-text-secondary">
              {routine.exerciseIds.length} {t('exercisesCount')}
            </span>
          </div>
        </div>

        {/* Title */}
        <div>
          <h3 className="text-xl sm:text-2xl font-black text-text-primary font-['Tajawal'] tracking-tight">
            {routine.name}
          </h3>
        </div>

        {/* Exercise Chips Preview */}
        {planStatus?.session?.prescriptions && planStatus.session.prescriptions.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {planStatus.session.prescriptions.map((presc, pIdx) => {
              const ex = exercises.find(e => e.id === presc.exerciseId);
              const name = ex ? (language === 'en' ? ex.name : ex.arabicName) : presc.exerciseId;
              return (
                <span
                  key={pIdx}
                  className="px-2.5 py-1 rounded-xl bg-bg-subtle border border-border-subtle text-[11px] text-text-secondary font-medium flex items-center gap-1.5"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-space-primary" />
                  <span>{name}</span>
                </span>
              );
            })}
          </div>
        )}

        {/* Start Button */}
        <button
          type="button"
          onClick={() => onStartRoutine(routine)}
          className="w-full min-h-12 py-3.5 sm:py-4 px-6 rounded-2xl bg-space-primary text-space-primary-fg font-black text-base sm:text-lg shadow-sm hover:bg-space-primary-hover active:scale-[0.99] transition-all flex items-center justify-center gap-3 cursor-pointer select-none"
        >
          <div className="w-8 h-8 rounded-xl bg-black/10 flex items-center justify-center">
            <Play className="w-5 h-5 fill-current ml-0.5" />
          </div>
          <span className="font-['Tajawal'] tracking-tight">
            {streakStats.hasWorkedOutToday ? `${t('restart')} ${t('todayWorkout')}` : `${t('start')} ${t('todayWorkout')}`}
          </span>
        </button>
      </div>
    </div>
  );
};
