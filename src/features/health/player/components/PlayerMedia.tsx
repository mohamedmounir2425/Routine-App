import React from 'react';
import { Video, Activity, BookOpen } from 'lucide-react';
import { Exercise } from '../../../../types';
import { ExerciseAnimation } from './ExerciseAnimation';
import { buildWorkoutVideoUrl } from '../../../../utils/youtube';

interface PlayerMediaProps {
  currentExercise: Exercise;
  viewMode: 'video' | 'animation';
  onSetViewMode: (mode: 'video' | 'animation') => void;
  isTvMode: boolean;
  isPaused?: boolean;
  readyCountdown?: number | null;
  onSkipReady?: () => void;
  onAddReadySeconds?: () => void;
  onOpenInstructions?: () => void;
  iframeRef: React.Ref<HTMLIFrameElement>;
  workoutVideoAutoplay?: boolean;
  workoutVideoMuted?: boolean;
  workoutVideoLoop?: boolean;
}

export const PlayerMedia: React.FC<PlayerMediaProps> = ({
  currentExercise,
  viewMode,
  onSetViewMode,
  isTvMode,
  isPaused = false,
  readyCountdown = null,
  onSkipReady,
  onAddReadySeconds,
  onOpenInstructions,
  iframeRef,
  workoutVideoAutoplay = true,
  workoutVideoMuted = true,
  workoutVideoLoop = true,
}) => {
  return (
    <div
      className={`w-full rounded-2xl border border-border-default bg-bg-surface shadow-[var(--shadow-card)] relative overflow-hidden flex flex-col items-center justify-center shrink-0 ${
        isTvMode ? 'h-[44vh] sm:h-[50vh]' : 'h-[36vh] sm:h-[42vh] max-h-[340px]'
      }`}
    >
      {/* Top Bar: Media Toggle Pills & Instructions Drawer Button */}
      <div className="absolute top-3 left-3 right-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
        {onOpenInstructions ? (
          <button
            type="button"
            onClick={onOpenInstructions}
            className="pointer-events-auto min-h-10 px-3 py-1.5 text-xs font-bold rounded-xl border border-border-default bg-bg-surface/90 text-space-text hover:bg-bg-surface flex items-center gap-1.5 shadow-sm backdrop-blur-md transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>شرح الحركة</span>
          </button>
        ) : (
          <span />
        )}

        <div className="pointer-events-auto flex gap-1 border border-border-default bg-bg-surface/90 backdrop-blur-md p-1 rounded-xl shadow-sm">
          <button
            type="button"
            onClick={() => onSetViewMode('animation')}
            className={`min-h-8 px-3 py-1 text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors ${
              viewMode === 'animation' ? 'bg-space-primary text-space-primary-fg shadow-xs' : 'text-text-muted hover:text-text-primary'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>رسم الحركة</span>
          </button>
          {currentExercise.videoUrl && (
            <button
              type="button"
              onClick={() => onSetViewMode('video')}
              className={`min-h-8 px-3 py-1 text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors ${
                viewMode === 'video' ? 'bg-danger-base text-on-accent shadow-xs' : 'text-text-muted hover:text-text-primary'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              <span>فيديو</span>
            </button>
          )}
        </div>
      </div>

      {/* Ready Phase Overlay Banner (الاستعداد) */}
      {readyCountdown !== null && (
        <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-bg-surface-elevated/95 border border-warning-border px-3.5 py-2 shadow-xl backdrop-blur-md">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-warning-soft font-mono text-base font-black text-warning-text">
              {readyCountdown > 0 ? readyCountdown : 'ابدأ'}
            </span>
            <span className="text-xs font-bold text-warning-text">
              {isPaused ? 'الاستعداد متوقف مؤقتًا' : 'استعد لبدء التمرين...'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {onAddReadySeconds && (
              <button
                type="button"
                onClick={onAddReadySeconds}
                className="min-h-9 rounded-lg border border-border-default bg-bg-subtle px-2.5 py-1 text-[11px] font-bold text-text-secondary hover:text-text-primary"
              >
                +3 ثوانٍ
              </button>
            )}
            {onSkipReady && (
              <button
                type="button"
                onClick={onSkipReady}
                className="min-h-9 rounded-lg bg-warning-base px-3 py-1 text-[11px] font-black text-on-accent hover:opacity-90"
              >
                بدء الآن
              </button>
            )}
          </div>
        </div>
      )}

      {viewMode === 'video' && currentExercise?.videoUrl ? (
        <div className="w-full h-full bg-black flex items-center justify-center">
          <iframe
            ref={iframeRef}
            key={`${currentExercise.id}-${workoutVideoAutoplay}-${workoutVideoMuted}-${workoutVideoLoop}`}
            src={buildWorkoutVideoUrl(currentExercise.videoUrl, {
              autoplay: workoutVideoAutoplay,
              mute: workoutVideoMuted,
              loop: workoutVideoLoop,
            })}
            title={currentExercise.name}
            className="w-full h-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      ) : (
        <ExerciseAnimation
          slug={currentExercise.animationSlug}
          category={currentExercise.category}
          isPaused={isPaused}
          className="w-full h-full scale-95 sm:scale-100"
        />
      )}
    </div>
  );
};
