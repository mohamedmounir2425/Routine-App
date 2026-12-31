import React from 'react';
import { ChevronLeft } from 'lucide-react';
import { Exercise } from '../../../../types';
import { ExerciseAnimation } from './ExerciseAnimation';

interface RestPhaseOverlayProps {
  restTimeLeft: number;
  formatTime: (seconds: number) => string;
  nextExercise?: Exercise;
  onAddRestSeconds: (sec: number) => void;
  onSkipRest: () => void;
}

export const RestPhaseOverlay: React.FC<RestPhaseOverlayProps> = ({
  restTimeLeft,
  formatTime,
  nextExercise,
  onAddRestSeconds,
  onSkipRest,
}) => {
  return (
    <div className="w-full max-w-md bg-bg-surface border border-space-border rounded-2xl p-5 sm:p-7 text-center shadow-[var(--shadow-elevated)] animate-in zoom-in duration-300 my-auto">
      <span className="px-4 py-1 rounded-full bg-space-soft border border-space-border text-space-text text-xs font-bold uppercase tracking-wider">
        استراحة واستعداد 🌿
      </span>

      <div className="my-4">
        <div className="text-xs text-text-muted mb-1">تنفس بعمق وفك التوتر</div>
        <div className="text-6xl sm:text-7xl font-black font-mono text-space-text tracking-tight">
          {formatTime(restTimeLeft)}
        </div>
      </div>

      {/* Next Exercise Preview with SVG Motion Thumbnail */}
      {nextExercise && (
        <div className="bg-bg-subtle border border-border-subtle rounded-2xl p-3.5 mb-5 flex items-center justify-between gap-3 text-right">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] text-space-text font-bold">التمرين القادم:</div>
            <div className="text-sm sm:text-base font-bold text-text-primary font-['Tajawal'] truncate">
              {nextExercise.arabicName}
            </div>
            <div className="text-xs text-text-muted">
              {nextExercise.reps ? `${nextExercise.reps} تكرار` : `${nextExercise.durationSeconds} ثانية`}
            </div>
          </div>
          <div className="w-20 h-16 shrink-0 rounded-xl bg-bg-surface border border-border-default overflow-hidden flex items-center justify-center">
            <ExerciseAnimation exercise={nextExercise} thumbnail className="h-full w-full border-0 rounded-none" />
          </div>
        </div>
      )}

      {/* Rest controls */}
      <div className="flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => onAddRestSeconds(10)}
          className="min-h-11 px-4 py-2.5 rounded-xl border border-border-default bg-bg-subtle text-xs font-bold text-text-secondary hover:text-text-primary transition-colors"
        >
          +10 ثوانٍ
        </button>
        <button
          type="button"
          onClick={onSkipRest}
          className="min-h-11 px-5 py-2.5 rounded-xl bg-space-primary text-space-primary-fg font-black text-xs sm:text-sm hover:bg-space-primary-hover transition-all flex items-center gap-1.5 shadow-sm"
        >
          <span>تخطي الراحة</span>
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
