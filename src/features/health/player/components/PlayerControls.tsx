import React from 'react';
import { Play, Pause, SkipForward, SkipBack, Check } from 'lucide-react';
import { triggerHaptic } from '../../../../utils/haptics';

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
    <div className="relative z-10 mx-auto flex w-full max-w-lg shrink-0 items-center justify-center gap-2 border-t border-border-default pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:gap-3">
      {/* Back / السابق */}
      <button
        type="button"
        onClick={() => {
          triggerHaptic(12);
          onPrev();
        }}
        disabled={currentIndex === 0}
        className="flex min-h-12 cursor-pointer items-center gap-1.5 rounded-2xl border border-border-default bg-bg-surface px-3 py-2.5 text-text-secondary shadow-xs transition-all hover:text-text-primary active:scale-95 disabled:pointer-events-none disabled:opacity-30 sm:px-4"
        title="التمرين السابق"
      >
        <SkipForward className="h-4 w-4 text-text-muted" />
        <span className="text-xs font-bold">السابق</span>
      </button>

      {/* Play / Pause */}
      <button
        type="button"
        onClick={() => {
          triggerHaptic(12);
          onTogglePause();
        }}
        aria-label={isPaused ? 'استئناف' : 'إيقاف مؤقت'}
        className={`flex min-h-12 cursor-pointer items-center justify-center gap-1.5 rounded-2xl border px-4 py-2.5 font-bold shadow-sm transition-all active:scale-95 sm:px-5 ${
          isPaused
            ? 'border-warning-base bg-warning-base text-on-accent'
            : 'border-border-strong bg-bg-surface-elevated text-text-primary hover:bg-bg-subtle'
        }`}
        title={isPaused ? 'استئناف المؤقت' : 'إيقاف كل المؤقتات مؤقتًا'}
      >
        {isPaused ? (
          <>
            <Play className="h-4 w-4 fill-current sm:h-5 sm:w-5" />
            <span className="text-xs font-black sm:text-sm">استئناف</span>
          </>
        ) : (
          <>
            <Pause className="h-4 w-4 fill-current sm:h-5 sm:w-5" />
            <span className="text-xs font-black sm:text-sm">إيقاف مؤقت</span>
          </>
        )}
      </button>

      {/* Complete / تم ✓ */}
      {onComplete && (
        <button
          type="button"
          onClick={() => {
            triggerHaptic(16);
            onComplete();
          }}
          className="flex min-h-12 cursor-pointer items-center gap-1.5 rounded-2xl bg-space-primary px-5 py-2.5 font-black text-space-primary-fg shadow-sm transition-all hover:bg-space-primary-hover active:scale-95 sm:px-6"
          title="إتمام التمرين الحالي والانتقال للتالي"
        >
          <Check className="h-4 w-4 stroke-[3] sm:h-5 sm:w-5" />
          <span className="text-xs font-black sm:text-sm">تم</span>
        </button>
      )}

      {/* Skip / تخطي */}
      <button
        type="button"
        onClick={() => {
          triggerHaptic(12);
          onNext();
        }}
        className="flex min-h-12 cursor-pointer items-center gap-1.5 rounded-2xl border border-border-default bg-bg-surface px-3 py-2.5 text-text-secondary shadow-xs transition-all hover:text-text-primary active:scale-95 sm:px-4"
        title="تخطي التمرين دون احتسابه مكتملًا"
      >
        <span className="text-xs font-bold">تخطي</span>
        <SkipBack className="h-4 w-4 text-text-muted" />
      </button>
    </div>
  );
};
