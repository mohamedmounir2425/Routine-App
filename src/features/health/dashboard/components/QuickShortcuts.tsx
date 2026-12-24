import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Routine } from '../../../../types';
import { useTranslation } from '../../../../i18n';

interface Props {
  miniRescueRoutine: Routine | null;
  onOpenDeskBreak: () => void;
  onStartRescue: (routine: Routine) => void;
  onNavigatePlanner: () => void;
}

export const QuickShortcuts: React.FC<Props> = ({
  miniRescueRoutine,
  onOpenDeskBreak,
  onStartRescue,
  onNavigatePlanner,
}) => {
  const { t, isRTL } = useTranslation();
  const ArrowIcon = isRTL ? ChevronLeft : ChevronRight;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-2.5 sm:gap-3 pt-1">
      {/* 1. Desk Break */}
      <div
        onClick={onOpenDeskBreak}
        className="min-h-11 rounded-2xl border border-border-default bg-bg-surface shadow-[var(--shadow-card)] p-3.5 flex items-center justify-between gap-3 cursor-pointer hover:border-space-border transition-all select-none group active:scale-[0.99]"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-space-soft border border-space-border flex items-center justify-center text-lg shrink-0 group-hover:scale-105 transition-transform">
            🧍‍♂️
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-text-primary font-['Tajawal'] truncate">{t('deskBreakTitle')}</div>
            <div className="text-[10px] text-text-muted truncate">{t('deskBreakDesc')}</div>
          </div>
        </div>
        <ArrowIcon className="w-4 h-4 text-text-muted group-hover:text-space-text group-hover:-translate-x-0.5 transition-all shrink-0" />
      </div>

      {/* 2. 5-min Rescue */}
      {miniRescueRoutine && (
        <div
          onClick={() => onStartRescue(miniRescueRoutine)}
          className="min-h-11 rounded-2xl border border-border-default bg-bg-surface shadow-[var(--shadow-card)] p-3.5 flex items-center justify-between gap-3 cursor-pointer hover:border-success-border transition-all select-none group active:scale-[0.99]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-success-soft border border-success-border flex items-center justify-center text-lg shrink-0 group-hover:scale-105 transition-transform">
              ⚡
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-text-primary font-['Tajawal'] truncate">{t('quickRescueTitle')}</div>
              <div className="text-[10px] text-text-muted truncate">{t('quickRescueDesc')}</div>
            </div>
          </div>
          <ArrowIcon className="w-4 h-4 text-text-muted group-hover:text-success-text group-hover:-translate-x-0.5 transition-all shrink-0" />
        </div>
      )}

      {/* 3. Planner */}
      <div
        onClick={onNavigatePlanner}
        className="min-h-11 rounded-2xl border border-border-default bg-bg-surface shadow-[var(--shadow-card)] p-3.5 flex items-center justify-between gap-3 cursor-pointer hover:border-info-border transition-all select-none group active:scale-[0.99]"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-info-soft border border-info-border flex items-center justify-center text-lg shrink-0 group-hover:scale-105 transition-transform">
            📅
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-text-primary font-['Tajawal'] truncate">{t('weeksPlanTitle')}</div>
            <div className="text-[10px] text-text-muted truncate">{t('weeksPlanDesc')}</div>
          </div>
        </div>
        <ArrowIcon className="w-4 h-4 text-text-muted group-hover:text-info-text group-hover:-translate-x-0.5 transition-all shrink-0" />
      </div>
    </div>
  );
};
