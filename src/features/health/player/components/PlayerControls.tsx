import React from 'react';
import { Play, Pause, SkipForward, SkipBack, Check } from 'lucide-react';

interface PlayerControlsProps {
  currentIndex: number;
  isPaused: boolean;
  onPrev: () => void;
  onTogglePause: () => void;
  onComplete?: () => void;
  onNext: () => void;
}

export const PlayerControls: React.FC<PlayerControlsProps> = ({
  currentIndex,
  isPaused,
  onPrev,
  onTogglePause,
  onComplete,
  onNext,
}) => {
  return (
    <div className="w-full max-w-lg mx-auto shrink-0 flex items-center justify-center gap-2 sm:gap-3 py-2.5 border-t border-border-default relative z-10">
      {/* Back / السابق button */}
      <button
        type="button"
        onClick={onPrev}
        disabled={currentIndex === 0}
        className="min-h-11 px-3 sm:px-4 py-2.5 rounded-2xl border border-border-default bg-bg-surface text-text-secondary hover:text-text-primary disabled:opacity-30 disabled:pointer-events-none transition-all active:scale-95 flex items-center gap-1.5 shadow-xs"
        title="التمرين السابق"
      >
        <SkipForward className="w-4 h-4 text-text-muted" />
        <span className="text-xs font-bold font-['Tajawal']">السابق</span>
      </button>

      {/* Play / Pause */}
      <button
        type="button"
        onClick={onTogglePause}
        aria-label={isPaused ? 'استئناف' : 'إيقاف مؤقت'}
        className={`min-h-11 px-4 sm:px-5 py-2.5 rounded-2xl font-bold border shadow-sm transition-all active:scale-95 flex items-center justify-center gap-1.5 ${
          isPaused
            ? 'bg-warning-base border-warning-base text-on-accent'
            : 'bg-bg-surface-elevated border-border-strong text-text-primary hover:bg-bg-subtle'
        }`}
        title={isPaused ? 'استئناف المؤقت' : 'إيقاف كل المؤقتات مؤقتًا'}
      >
        {isPaused ? (
          <>
            <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
            <span className="text-xs sm:text-sm font-black font-['Tajawal']">استئناف</span>
          </>
        ) : (
          <>
            <Pause className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
            <span className="text-xs sm:text-sm font-black font-['Tajawal']">إيقاف مؤقت</span>
          </>
        )}
      </button>

      {/* Complete / تم ✓ button */}
      {onComplete && (
        <button
          type="button"
          onClick={onComplete}
          className="min-h-11 px-4 sm:px-5 py-2.5 rounded-2xl bg-space-primary text-space-primary-fg font-black shadow-sm hover:bg-space-primary-hover transition-all active:scale-95 flex items-center gap-1.5"
          title="إتمام التمرين الحالي والانتقال للتالي"
        >
          <Check className="w-4 h-4 sm:w-5 sm:h-5 stroke-[3]" />
          <span className="text-xs sm:text-sm font-black font-['Tajawal']">تم</span>
        </button>
      )}

      {/* Skip / تخطي button */}
      <button
        type="button"
        onClick={onNext}
        className="min-h-11 px-3 sm:px-4 py-2.5 rounded-2xl border border-border-default bg-bg-surface text-text-secondary hover:text-text-primary transition-all active:scale-95 flex items-center gap-1.5 shadow-xs"
        title="تخطي التمرين دون احتسابه مكتملًا"
      >
        <span className="text-xs font-bold font-['Tajawal']">تخطي</span>
        <SkipBack className="w-4 h-4 text-text-muted" />
      </button>
    </div>
  );
};
