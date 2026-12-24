import React from 'react';
import { Calendar, Check } from 'lucide-react';
import { TodayPlanStatus } from '../../../../db';
import { useTranslation } from '../../../../i18n';

interface Props {
  planStatus: TodayPlanStatus | null;
  weeklyCompletion?: { [dayOfWeek: number]: boolean };
}

export const WeeklyTracker: React.FC<Props> = ({ planStatus, weeklyCompletion = {} }) => {
  const { t, language } = useTranslation();

  const daysList = [
    { num: 6, short: language === 'ar' ? 'سبت' : 'Sat' },
    { num: 0, short: language === 'ar' ? 'أحد' : 'Sun' },
    { num: 1, short: language === 'ar' ? 'إثنين' : 'Mon' },
    { num: 2, short: language === 'ar' ? 'ثلاثاء' : 'Tue' },
    { num: 3, short: language === 'ar' ? 'أربعاء' : 'Wed' },
    { num: 4, short: language === 'ar' ? 'خميس' : 'Thu' },
    { num: 5, short: language === 'ar' ? 'جمعة' : 'Fri' },
  ];

  const completedCount = Object.values(weeklyCompletion).filter(Boolean).length;

  return (
    <div className="rounded-2xl border border-border-default bg-bg-surface shadow-[var(--shadow-card)] p-3.5 sm:p-4">
      <div className="flex items-center justify-between gap-2 mb-2.5 px-1">
        <div className="flex items-center gap-2 min-w-0">
          <Calendar className="w-3.5 h-3.5 text-space-text shrink-0" />
          <h3 className="text-xs font-bold text-text-primary font-['Tajawal'] truncate">
            {t('weeklyProgressTitle')} {planStatus ? `(${language === 'ar' ? `الأسبوع ${planStatus.weekNumber}` : `Week ${planStatus.weekNumber}`})` : ''}
          </h3>
        </div>
        <span className="text-[11px] font-mono text-space-text font-bold shrink-0">
          {completedCount}/7 {t('completed')}
        </span>
      </div>

      <div className="grid grid-cols-7 gap-1 sm:gap-2 text-center">
        {daysList.map(day => {
          const todayDay = new Date().getDay();
          const isToday = day.num === todayDay;
          const isDone = !!weeklyCompletion[day.num];

          return (
            <div
              key={day.num}
              className={`min-w-0 flex flex-col items-center py-2 px-1 rounded-xl transition-all ${
                isToday
                  ? 'bg-space-soft ring-2 ring-space-border'
                  : isDone
                  ? 'bg-success-soft'
                  : 'opacity-80'
              }`}
            >
              <span className={`text-[10px] sm:text-xs mb-1 font-bold truncate ${isToday ? 'text-space-text' : 'text-text-muted'}`}>
                {day.short}
              </span>
              <div
                className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg sm:rounded-xl flex items-center justify-center text-[10px] sm:text-xs font-black transition-all ${
                  isDone
                    ? 'bg-success-base text-on-accent font-black shadow-xs'
                    : isToday
                    ? 'bg-space-soft text-space-text border border-space-border text-[9px]'
                    : 'bg-bg-subtle border border-border-subtle text-text-muted'
                }`}
              >
                {isDone ? (
                  <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[3]" />
                ) : isToday ? (
                  t('today')
                ) : (
                  '○'
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
