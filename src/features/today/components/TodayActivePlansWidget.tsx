import React from 'react';
import { Target, ChevronLeft, Clock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ActivePlanSummary } from '../todayTypes';
import { cn } from '../../../lib/utils';

interface TodayActivePlansWidgetProps {
  plans: ActivePlanSummary[];
}

const HEALTH_STYLE_MAP: Record<
  NonNullable<ActivePlanSummary['healthStatus']>,
  { label: string; badgeClass: string; dotClass: string }
> = {
  on_track: {
    label: 'على المسار',
    badgeClass: 'bg-success-soft text-success-text',
    dotClass: 'bg-success-base',
  },
  at_risk: {
    label: 'يحتاج انتباه',
    badgeClass: 'bg-warning-soft text-warning-text',
    dotClass: 'bg-warning-base',
  },
  off_track: {
    label: 'متأخر',
    badgeClass: 'bg-danger-soft text-danger-text',
    dotClass: 'bg-danger-base',
  },
};

function formatHoursShort(minutes: number): string {
  const hrs = minutes / 60;
  return Number.isInteger(hrs) ? String(hrs) : hrs.toFixed(1);
}

export const TodayActivePlansWidget: React.FC<TodayActivePlansWidgetProps> = ({ plans }) => {
  const navigate = useNavigate();

  if (!plans || plans.length === 0) return null;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2 min-w-0">
          <Target className="w-4 h-4 text-space-text shrink-0" />
          <h3 className="text-sm sm:text-base font-bold text-text-primary font-['Tajawal'] tracking-tight truncate">
            الأهداف الاستراتيجية النشطة
          </h3>
        </div>

        <button
          type="button"
          onClick={() => navigate('/plans')}
          className="min-h-11 flex items-center gap-1 text-xs text-space-text hover:opacity-80 font-bold cursor-pointer transition-colors shrink-0"
        >
          <span>لوحة القيادة</span>
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {plans.map((plan) => {
          const healthMeta = plan.healthStatus ? HEALTH_STYLE_MAP[plan.healthStatus] : null;
          const logged = plan.weeklyLoggedMinutes ?? 0;
          const target = plan.weeklyTargetMinutes ?? 0;
          const showRhythm = logged > 0 || target > 0;
          const subtitleText = plan.nextMilestoneTitle
            ? `المحطة القادمة: ${plan.nextMilestoneTitle}`
            : plan.nextTargetLabel
              ? `المقياس: ${plan.nextTargetLabel}`
              : null;

          return (
            <button
              key={plan.id}
              type="button"
              onClick={() => navigate(`/plans/roadmap/${plan.id}`)}
              className="w-full text-right bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-4 border border-border-default hover:border-space-border cursor-pointer space-y-3 transition-all hover:scale-[1.005] min-w-0"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <h4 className="text-sm font-bold text-text-primary truncate font-['Tajawal']">
                      {plan.title}
                    </h4>
                    {healthMeta && (
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0',
                          healthMeta.badgeClass
                        )}
                      >
                        <span className={cn('size-1.5 rounded-full shrink-0', healthMeta.dotClass)} />
                        <span>{healthMeta.label}</span>
                      </span>
                    )}
                  </div>
                  {subtitleText && (
                    <p className="text-[11px] text-text-muted truncate">
                      {subtitleText}
                    </p>
                  )}
                </div>

                <span className="text-sm font-black font-mono tabular-nums text-space-text shrink-0">
                  {plan.progressPercent}%
                </span>
              </div>

              {/* Mini Progress Bar */}
              <div className="h-1.5 w-full rounded-full bg-bg-subtle overflow-hidden">
                <div
                  className={cn(
                    'h-full rounded-full transition-all duration-300',
                    plan.healthStatus === 'off_track'
                      ? 'bg-danger-base'
                      : plan.healthStatus === 'at_risk'
                        ? 'bg-warning-base'
                        : 'bg-space-primary'
                  )}
                  style={{ width: `${plan.progressPercent}%` }}
                />
              </div>

              {/* Footer: Weekly Rhythm */}
              {showRhythm && (
                <div className="flex items-center justify-between gap-2 pt-0.5 text-[10.5px] font-bold text-text-muted">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3 shrink-0" />
                    <span className="font-mono tabular-nums">
                      {target > 0
                        ? `${formatHoursShort(logged)} / ${formatHoursShort(target)} س أسبوعياً`
                        : `${formatHoursShort(logged)} س هذا الأسبوع`}
                    </span>
                  </span>
                  {plan.todayActionCount > 0 && (
                    <span className="font-mono tabular-nums">
                      {plan.todayActionCount} مهام متبقية
                    </span>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
