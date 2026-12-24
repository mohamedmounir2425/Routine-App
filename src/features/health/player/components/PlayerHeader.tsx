import React from 'react';
import { X, Volume2, VolumeX, Maximize2, Minimize2 } from 'lucide-react';
import { Exercise } from '../../../../types';

interface PlayerHeaderProps {
  routineName: string;
  currentIndex: number;
  totalExercises: number;
  progressPercent: number;
  isMuted: boolean;
  onToggleMute: () => void;
  isTvMode: boolean;
  onToggleTvMode: () => void;
  onOpenExitConfirm: () => void;
  sessionExercises: Exercise[];
  currentExerciseDuration: number;
  timeLeft: number;
  phase: 'exercise' | 'rest' | 'completed';
}

export const PlayerHeader: React.FC<PlayerHeaderProps> = ({
  routineName,
  currentIndex,
  totalExercises,
  progressPercent,
  isMuted,
  onToggleMute,
  isTvMode,
  onToggleTvMode,
  onOpenExitConfirm,
  sessionExercises,
  currentExerciseDuration,
  timeLeft,
  phase,
}) => {
  return (
    <div className="w-full max-w-3xl mx-auto shrink-0 pb-2 border-b border-border-default relative z-10">
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={onOpenExitConfirm}
            aria-label="إنهاء الجلسة والخروج"
            className="grid size-11 shrink-0 place-items-center rounded-xl border border-border-default bg-bg-surface text-text-muted hover:text-text-primary transition-colors"
            title="إنهاء الجلسة والخروج"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <span className="inline-block max-w-full truncate text-[11px] sm:text-xs font-bold px-2.5 py-0.5 rounded-full bg-space-soft border border-space-border text-space-text font-['Tajawal']">
              {routineName}
            </span>
            <div className="text-[10px] sm:text-[11px] text-text-muted mt-0.5 font-medium">
              التمرين {currentIndex + 1} من {totalExercises}
            </div>
          </div>
        </div>

        {/* Action icons & Percentage Pill */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Live Progress Percentage Badge */}
          <span className="px-2.5 py-1 rounded-xl border border-space-border bg-space-soft text-space-text font-mono text-xs font-black shadow-xs flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-space-primary animate-ping" />
            <span>{Math.round(progressPercent)}%</span>
          </span>

          {/* Sound Mute Toggle */}
          <button
            onClick={onToggleMute}
            aria-label={isMuted ? 'تشغيل الصوت' : 'كتم الصوت'}
            className={`grid size-11 place-items-center rounded-xl border transition-colors ${
              isMuted
                ? 'bg-danger-soft border-danger-border text-danger-text'
                : 'border-border-default bg-bg-surface text-text-secondary hover:text-text-primary'
            }`}
            title={isMuted ? 'تشغيل الصوت والتوجيه' : 'كتم الصوت'}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {/* TV / Big Screen Toggle */}
          <button
            onClick={onToggleTvMode}
            aria-label={isTvMode ? 'تصغير الشاشة' : 'وضع الشاشة الكبيرة'}
            className={`grid size-11 place-items-center rounded-xl border transition-colors ${
              isTvMode
                ? 'bg-info-base text-on-accent border-info-base'
                : 'border-border-default bg-bg-surface text-text-secondary hover:text-text-primary'
            }`}
            title={isTvMode ? 'تصغير الشاشة' : 'وضع الشاشة الكبيرة (TV)'}
          >
            {isTvMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Segmented Progress Tracker */}
      <div
        className="w-full flex items-center gap-1.5 sm:gap-2 mt-2.5"
        title={`إنجاز الجلسة: ${Math.round(progressPercent)}%`}
      >
        {sessionExercises.map((_, idx) => {
          const isCompleted = idx < currentIndex;
          const isCurrent = idx === currentIndex;
          const currentPercent = isCurrent
            ? phase === 'exercise'
              ? ((currentExerciseDuration - timeLeft) / (currentExerciseDuration || 60)) * 100
              : 100
            : 0;

          return (
            <div
              key={idx}
              className="flex-1 h-2 sm:h-2.5 rounded-full bg-bg-subtle border border-border-subtle overflow-hidden relative"
            >
              {isCompleted && (
                <div className="w-full h-full bg-success-base" />
              )}
              {isCurrent && (
                <div
                  className="h-full bg-space-primary transition-all duration-300 relative rounded-full"
                  style={{ width: `${Math.max(6, currentPercent)}%` }}
                >
                  <div className="absolute top-0 right-0 bottom-0 w-2 bg-text-on-accent rounded-full animate-pulse opacity-80" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
