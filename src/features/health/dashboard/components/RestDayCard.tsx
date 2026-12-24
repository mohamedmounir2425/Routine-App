import React from 'react';
import { Clock } from 'lucide-react';
import { Routine } from '../../../../types';
import { TodayPlanStatus } from '../../../../db';
import { useTranslation } from '../../../../i18n';

interface Props {
  planStatus: TodayPlanStatus | null;
  miniRescueRoutine: Routine | null;
  onStartRoutine: (routine: Routine) => void;
  onNavigatePlanner: () => void;
}

export const RestDayCard: React.FC<Props> = ({
  planStatus,
  miniRescueRoutine,
  onStartRoutine,
  onNavigatePlanner,
}) => {
  const { t } = useTranslation();

  return (
    <div className="rounded-2xl border border-border-default bg-bg-surface shadow-[var(--shadow-card)] p-6 sm:p-7 text-center space-y-4">
      <div className="w-14 h-14 mx-auto rounded-2xl bg-success-soft border border-success-border flex items-center justify-center text-2xl shadow-xs">
        🌿
      </div>
      <div>
        <h3 className="text-xl sm:text-2xl font-black text-text-primary font-['Tajawal'] tracking-tight">
          {t('restDayTitle')}
        </h3>
        <p className="text-xs sm:text-sm text-text-muted mt-1 max-w-md mx-auto">
          {t('restDayDesc')}
        </p>
      </div>

      {planStatus?.nextSession && (
        <div className="inline-flex flex-wrap items-center justify-center gap-2 px-3.5 py-1.5 rounded-xl bg-bg-subtle border border-border-subtle text-xs text-text-secondary">
          <Clock className="w-3.5 h-3.5 text-space-text" />
          <span>{t('nextSession')}</span>
          <strong className="text-text-primary font-bold font-['Tajawal']">
            {planStatus.nextSession.dayNameAr} ({planStatus.nextSession.title})
          </strong>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
        {miniRescueRoutine && (
          <button
            type="button"
            onClick={() => onStartRoutine(miniRescueRoutine)}
            className="min-h-11 px-4 py-2.5 rounded-xl bg-space-soft border border-space-border text-space-text hover:bg-space-primary hover:text-space-primary-fg text-xs font-bold transition-all cursor-pointer select-none active:scale-95"
          >
            {t('lightStretch5m')}
          </button>
        )}
        <button
          type="button"
          onClick={onNavigatePlanner}
          className="min-h-11 px-4 py-2.5 rounded-xl border border-border-default bg-bg-subtle text-text-secondary hover:text-text-primary text-xs font-bold transition-all cursor-pointer select-none active:scale-95"
        >
          {t('viewPlan')}
        </button>
      </div>
    </div>
  );
};
