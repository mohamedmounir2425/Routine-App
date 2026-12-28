import React from 'react';
import { 
  Zap, 
  Clock, 
  CheckCircle2, 
  Play, 
  BookOpen
} from 'lucide-react';
import { TodayItem } from '../todayTypes';

interface TodayNextUpCardProps {
  nextUp: TodayItem | null;
  onExecuteAction: (item: TodayItem) => void;
}

const SPACE_ACCENTS: Record<string, { label: string; emoji: string; surface: string; border: string }> = {
  worship: { label: 'عبادة', emoji: '🕌', surface: 'bg-success-soft/40', border: 'border-success-border' },
  health: { label: 'صحة', emoji: '🏋️', surface: 'bg-info-soft/40', border: 'border-info-border' },
  work: { label: 'عمل', emoji: '💼', surface: 'bg-space-soft/50', border: 'border-space-border' },
  home: { label: 'منزل', emoji: '🏠', surface: 'bg-warning-soft/40', border: 'border-warning-border' },
  plans: { label: 'خطة', emoji: '🎯', surface: 'bg-space-soft/50', border: 'border-space-border' },
};

export const TodayNextUpCard: React.FC<TodayNextUpCardProps> = ({
  nextUp,
  onExecuteAction,
}) => {
  if (!nextUp) {
    return (
      <div className="bg-success-soft/40 shadow-[var(--shadow-card)] rounded-3xl p-6 sm:p-7 border border-success-border text-center space-y-2">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-success-soft border border-success-border text-success-text flex items-center justify-center text-2xl">
          🎉
        </div>
        <h3 className="text-base sm:text-lg font-black text-text-primary font-['Tajawal']">
          كل شيء منجز حتى الآن!
        </h3>
        <p className="text-xs text-text-muted max-w-sm mx-auto">
          أتممت كافة بنود اليوم المحددة، أو لا توجد مهام عاجلة في الوقت الراهن. استمتع بيومك أو أضف مهمة جديدة.
        </p>
      </div>
    );
  }

  const spaceConfig = SPACE_ACCENTS[nextUp.space] || SPACE_ACCENTS.work;

  const renderActionButton = () => {
    switch (nextUp.actionType) {
      case 'start_workout':
        return (
          <button
            onClick={() => onExecuteAction(nextUp)}
            className="min-h-11 flex items-center gap-2 px-5 py-3 rounded-2xl bg-info-base hover:opacity-90 text-on-accent font-black text-xs sm:text-sm shadow-xl cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>ابدأ التمرين الآن</span>
          </button>
        );

      case 'log_prayer':
        return (
          <button
            onClick={() => onExecuteAction(nextUp)}
            className="min-h-11 flex items-center gap-2 px-5 py-3 rounded-2xl bg-success-base hover:opacity-90 text-on-accent font-black text-xs sm:text-sm shadow-xl cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>تمت الصلاة بفضل الله</span>
          </button>
        );

      case 'open_azkar':
        return (
          <button
            onClick={() => onExecuteAction(nextUp)}
            className="min-h-11 flex items-center gap-2 px-5 py-3 rounded-2xl bg-success-base hover:opacity-90 text-on-accent font-black text-xs sm:text-sm shadow-xl cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <BookOpen className="w-4 h-4" />
            <span>قراءة الأذكار</span>
          </button>
        );

      case 'complete_project_step':
        return (
          <button
            onClick={() => onExecuteAction(nextUp)}
            className="min-h-11 flex items-center gap-2 px-5 py-3 rounded-2xl bg-warning-base hover:opacity-90 text-on-accent font-black text-xs sm:text-sm shadow-xl cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>إنجاز هذه الخطوة</span>
          </button>
        );

      case 'toggle_finance_commitment':
        return (
          <button
            onClick={() => onExecuteAction(nextUp)}
            className="min-h-11 flex items-center gap-2 px-5 py-3 rounded-2xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg font-bold text-xs sm:text-sm shadow-xl cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{nextUp.isCompleted ? 'تم السداد' : 'تسجيل السداد'}</span>
          </button>
        );

      case 'open_quran':
        return (
          <button
            onClick={() => onExecuteAction(nextUp)}
            className="min-h-11 flex items-center gap-2 px-5 py-3 rounded-2xl bg-success-base hover:opacity-90 text-on-accent font-black text-xs sm:text-sm shadow-xl cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <BookOpen className="w-4 h-4" />
            <span>فتح الورد القرآني</span>
          </button>
        );

      default:
        return (
          <button
            onClick={() => onExecuteAction(nextUp)}
            className="min-h-11 flex items-center gap-2 px-5 py-3 rounded-2xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg font-black text-xs sm:text-sm shadow-xl cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>إتمام المهمة الآن</span>
          </button>
        );
    }
  };

  return (
    <div className={`bg-bg-surface shadow-[var(--shadow-card)] rounded-3xl p-5 sm:p-6 border ${spaceConfig.border} ${spaceConfig.surface} relative overflow-hidden transition-all duration-300`}>
      {/* Decorative Glow Blob */}
      <div className="absolute -top-12 -left-12 w-36 h-36 rounded-full bg-space-soft blur-2xl pointer-events-none" />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 relative z-[var(--z-base)]">
        <div className="space-y-2.5 min-w-0">
          {/* Top Tag: NEXT UP Label */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-1 rounded-xl text-[11px] font-black uppercase tracking-wider bg-success-soft text-success-text border border-success-border flex items-center gap-1.5 shadow-sm">
              <Zap className="w-3.5 h-3.5 fill-current" />
              ما التالي؟ · الخطوة القادمة
            </span>

            <span className="px-2.5 py-1 rounded-xl text-[11px] font-bold bg-bg-surface text-text-secondary border border-border-default flex items-center gap-1">
              <span>{spaceConfig.emoji}</span>
              <span>{spaceConfig.label}</span>
            </span>

            {nextUp.scheduledTime && (
              <span className="px-2.5 py-1 rounded-xl text-[11px] font-bold bg-info-soft text-info-text border border-info-border flex items-center gap-1 font-mono">
                <Clock className="w-3 h-3" />
                {nextUp.scheduledTime}
              </span>
            )}
          </div>

          {/* Title & Subtitle */}
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-black text-text-primary font-['Tajawal'] tracking-tight break-words">
              {nextUp.title}
            </h2>
            {nextUp.subtitle && (
              <p className="text-xs sm:text-sm text-text-secondary font-medium mt-0.5 break-words">
                {nextUp.subtitle}
              </p>
            )}
          </div>

          {/* Meta details */}
          <div className="flex flex-wrap items-center gap-3 text-xs text-text-muted pt-0.5">
            {nextUp.estimatedMinutes && (
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-text-muted" />
                <span>المدة المتوقعة: {nextUp.estimatedMinutes} دقيقة</span>
              </span>
            )}
            {nextUp.categoryLabel && (
              <span className="text-text-muted">
                · {nextUp.categoryLabel}
              </span>
            )}
          </div>
        </div>

        {/* Primary Action Button */}
        <div className="shrink-0 pt-2 sm:pt-0">
          {renderActionButton()}
        </div>
      </div>
    </div>
  );
};
