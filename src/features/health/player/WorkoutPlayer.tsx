import React, { useEffect, useState } from 'react';
import { Play, RotateCcw, X } from 'lucide-react';
import { Routine, Exercise, WorkoutLog } from '../../../types';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { useBackClose } from '../../../hooks/useBackClose';
import { CompletionModal } from './components/CompletionModal';
import { usePlayerLogic } from './usePlayerLogic';
import { PlayerHeader } from './components/PlayerHeader';
import { PlayerMedia } from './components/PlayerMedia';
import { PlayerExerciseInfo } from './components/PlayerExerciseInfo';
import { PlayerControls } from './components/PlayerControls';
import { RestPhaseOverlay } from './components/RestPhaseOverlay';
import { PlayerModals } from './components/PlayerModals';
import { ExerciseAnimation } from './components/ExerciseAnimation';
import { buildWorkoutVideoUrl } from '../../../utils/youtube';

interface WorkoutPlayerProps {
  routine: Routine;
  exercises: Exercise[];
  allAvailableExercises?: Exercise[];
  defaultRestSeconds?: number;
  soundEnabled?: boolean;
  voiceCoachEnabled?: boolean;
  isTvModeInitial?: boolean;
  workoutVideoAutoplay?: boolean;
  workoutVideoMuted?: boolean;
  workoutVideoLoop?: boolean;
  defaultViewMode?: 'video' | 'animation';
  onClose: () => void;
  onFinishWorkout: (logData: Omit<WorkoutLog, 'id'>) => void | Promise<void>;
}

export const WorkoutPlayer: React.FC<WorkoutPlayerProps> = ({
  routine,
  exercises,
  allAvailableExercises = [],
  defaultRestSeconds = 15,
  soundEnabled = true,
  voiceCoachEnabled = true,
  isTvModeInitial = false,
  workoutVideoAutoplay = true,
  workoutVideoMuted = true,
  workoutVideoLoop = true,
  defaultViewMode = 'animation',
  onClose,
  onFinishWorkout,
}) => {
  const [isTvMode, setIsTvMode] = useState<boolean>(isTvModeInitial);
  const [viewMode, setViewMode] = useState<'video' | 'animation'>(defaultViewMode);
  const [instructionsOpen, setInstructionsOpen] = useState<boolean>(false);

  const {
    sessionExercises,
    completedCount,
    finishSession,
    startFreshSession,
    resumeSavedSession,
    savedSession,
    clearSavedSession,
    currentIndex,
    phase,
    timeLeft,
    restTimeLeft,
    isPaused,
    setIsPaused,
    isMuted,
    setIsMuted,
    showExitConfirm,
    setShowExitConfirm,
    showSwapModal,
    setShowSwapModal,
    totalElapsedTime,
    currentExercise,
    nextExercise,
    progressPercent,
    iframeRef,
    handlePrev,
    handleCompleteCurrent,
    handleSkip,
    handleSkipRest,
    handleAddRestSeconds,
    handleAddExerciseSeconds,
    handleSwapExercise,
    formatTime,
    setTracker,
  } = usePlayerLogic({
    routine,
    exercises,
    defaultRestSeconds,
    soundEnabled,
    voiceCoachEnabled,
    workoutVideoAutoplay,
    initialPhase: 'overview',
  });

  // Back button closes overview directly, or pauses and asks for exit confirmation during active workout
  useBackClose(phase === 'overview', onClose);
  useBackClose(
    (phase === 'exercise' || phase === 'rest') && !instructionsOpen && !showSwapModal && !showExitConfirm,
    () => {
      setIsPaused(true);
      setShowExitConfirm(true);
    }
  );

  // Always fall back to animation when current exercise has no video URL
  useEffect(() => {
    if (currentExercise && !currentExercise.videoUrl && viewMode === 'video') {
      setViewMode('animation');
    }
  }, [currentExercise, viewMode]);

  if (!currentExercise) return null;

  if (phase === 'completed') {
    return (
      <CompletionModal
        routine={routine}
        durationSeconds={totalElapsedTime}
        exercisesCompletedCount={completedCount}
        onDiscard={() => {
          clearSavedSession();
          onClose();
        }}
        onSaveAndClose={async (log) => {
          await onFinishWorkout({ ...log, executionSnapshot: sessionExercises });
          clearSavedSession();
        }}
      />
    );
  }

  // Screen 1: تفاصيل الجلسة (Pre-Start Overview & Resume Choice)
  if (phase === 'overview') {
    return (
      <div className="fixed inset-0 z-[var(--z-modal)] flex flex-col justify-between overflow-y-auto bg-bg-canvas/98 p-4 text-text-primary backdrop-blur-2xl sm:p-6" dir="rtl">
        <div className="mx-auto my-auto w-full max-w-2xl space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="inline-block rounded-full border border-space-border bg-space-soft px-3 py-0.5 text-xs font-bold text-space-text">
                تفاصيل الجلسة
              </span>
              <h1 className="mt-2 font-['Tajawal'] text-2xl font-black text-text-primary sm:text-3xl">
                {routine.name}
              </h1>
              {routine.description && (
                <p className="mt-1 text-sm text-text-secondary">{routine.description}</p>
              )}
              <p className="mt-2 text-xs text-text-muted">
                {sessionExercises.length} تمارين · الوقت التقديري {routine.totalEstimatedMinutes || 10} دقيقة
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق المشغل"
              className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl border border-border-default bg-bg-surface text-text-muted transition-colors hover:text-text-primary"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {savedSession && (
            <div className="space-y-3 rounded-2xl border border-warning-border bg-warning-soft p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-sm text-warning-text">لديك جلسة غير مكتملة محفوظة</strong>
                <span className="rounded-full border border-warning-border bg-bg-surface/80 px-2.5 py-0.5 text-xs font-bold text-warning-text">
                  التمرين {Math.min(sessionExercises.length, savedSession.currentIndex + 1)} من {sessionExercises.length}
                </span>
              </div>
              <p className="text-xs text-text-secondary">
                يمكنك استكمال الجلسة من نفس التمرين والمجموعة والوقت المتبقي، أو البدء من جديد.
              </p>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={resumeSavedSession}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-space-primary px-5 text-sm font-black text-space-primary-fg shadow-xs transition-all hover:bg-space-primary-hover active:scale-[0.98]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>استكمال الجلسة</span>
                </button>
                <button
                  type="button"
                  onClick={startFreshSession}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border-default bg-bg-surface px-4 text-sm font-bold text-text-primary transition-colors hover:bg-bg-subtle"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>بدء من جديد</span>
                </button>
              </div>
            </div>
          )}

          <div className="max-h-[52vh] space-y-2.5 overflow-y-auto pe-1">
            {sessionExercises.map((ex, idx) => {
              const presc = routine.prescriptions?.find((p) => p.exerciseId === ex.id);
              const sets = presc?.sets ?? 1;
              const reps = presc?.reps ?? ex.reps;
              const secs = presc?.durationSeconds ?? presc?.holdSeconds ?? ex.durationSeconds ?? 45;
              const sides = presc?.sides === 'each';
              return (
                <div
                  key={ex.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-border-default bg-bg-surface p-3 shadow-[var(--shadow-card)]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="h-12 w-14 shrink-0 overflow-hidden rounded-xl border border-border-subtle bg-bg-subtle">
                      <ExerciseAnimation exercise={ex} thumbnail className="h-full w-full border-0 rounded-none" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-text-primary sm:text-base">
                        {idx + 1}. {ex.arabicName || ex.name}
                      </h3>
                      <p className="text-xs text-text-muted">
                        {sets} مجموعة · {reps ? `${reps} تكرار` : `${secs} ثانية`}
                        {sides ? ' (لكل جانب)' : ''} · راحة {ex.restAfterSeconds ?? defaultRestSeconds}ث
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {!savedSession && (
            <button
              type="button"
              onClick={startFreshSession}
              className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-space-primary py-3.5 text-base font-black text-space-primary-fg shadow-sm transition-all hover:bg-space-primary-hover active:scale-[0.98]"
            >
              <Play className="h-5 w-5 fill-current" />
              <span>ابدأ الجلسة الآن</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const activePrescription =
    setTracker.presc || routine.prescriptions?.find((p) => p.exerciseId === currentExercise.id);

  return (
    <div
      dir="rtl"
      className={`fixed inset-0 z-[var(--z-modal)] flex h-[100dvh] max-h-[100dvh] w-full flex-col justify-between overflow-hidden bg-bg-canvas/98 text-text-primary select-none backdrop-blur-2xl ${
        isTvMode ? 'p-3 sm:p-6' : 'p-2.5 sm:p-4'
      }`}
    >
      {/* Ambient Orbs */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
        <div className="liquid-orb-1 absolute -top-16 -right-16 h-80 w-80 rounded-full bg-space-soft blur-[100px]" />
        <div className="liquid-orb-2 absolute bottom-10 -left-16 h-80 w-80 rounded-full bg-success-soft blur-[100px]" />
      </div>

      {/* Header */}
      <PlayerHeader
        routineName={routine.name}
        currentIndex={currentIndex}
        totalExercises={sessionExercises.length}
        progressPercent={progressPercent}
        isMuted={isMuted}
        onToggleMute={() => setIsMuted(!isMuted)}
        isTvMode={isTvMode}
        onToggleTvMode={() => setIsTvMode(!isTvMode)}
        onOpenExitConfirm={() => {
          setIsPaused(true);
          setShowExitConfirm(true);
        }}
        sessionExercises={sessionExercises}
        currentExerciseDuration={currentExercise.durationSeconds}
        timeLeft={timeLeft}
        phase={phase}
      />

      {/* Main Content Area */}
      <div className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col items-center justify-between gap-2 overflow-hidden py-2 sm:gap-3 sm:py-3">
        {phase === 'exercise' ? (
          <div className="flex h-full w-full flex-col items-center justify-between gap-2 overflow-hidden sm:gap-3">
            <PlayerMedia
              currentExercise={currentExercise}
              viewMode={currentExercise.videoUrl ? viewMode : 'animation'}
              onSetViewMode={setViewMode}
              isTvMode={isTvMode}
              isPaused={isPaused}
              readyCountdown={setTracker.readyCountdown}
              onSkipReady={setTracker.skipReadyCountdown}
              onAddReadySeconds={() => setTracker.addReadySeconds(3)}
              onOpenInstructions={() => {
                setIsPaused(true);
                setInstructionsOpen(true);
              }}
              iframeRef={iframeRef}
              workoutVideoAutoplay={workoutVideoAutoplay}
              workoutVideoMuted={workoutVideoMuted}
              workoutVideoLoop={workoutVideoLoop}
            />

            <PlayerExerciseInfo
              currentExercise={currentExercise}
              routine={routine}
              currentIndex={currentIndex}
              totalExercises={sessionExercises.length}
              timeLeft={timeLeft}
              onOpenSwapModal={() => setShowSwapModal(true)}
              onOpenInstructions={() => {
                setIsPaused(true);
                setInstructionsOpen(true);
              }}
              hasAvailableExercises={allAvailableExercises.length > 0}
              setTracker={setTracker}
              isPaused={isPaused}
              onAddExerciseSeconds={handleAddExerciseSeconds}
            />
          </div>
        ) : (
          <RestPhaseOverlay
            restTimeLeft={restTimeLeft}
            formatTime={formatTime}
            nextExercise={nextExercise}
            onAddRestSeconds={handleAddRestSeconds}
            onSkipRest={handleSkipRest}
          />
        )}
      </div>

      {/* Bottom Controls */}
      <PlayerControls
        currentIndex={currentIndex}
        isPaused={isPaused}
        onPrev={handlePrev}
        onTogglePause={() => setIsPaused(!isPaused)}
        onComplete={handleCompleteCurrent}
        onNext={handleSkip}
      />

      {/* Screen 5: شرح الحركة (ResponsiveOverlay) */}
      <ResponsiveOverlay
        open={instructionsOpen}
        onOpenChange={setInstructionsOpen}
        kind="details"
        title={`شرح الحركة · ${currentExercise.arabicName}`}
        desktopClassName="max-w-xl"
      >
        <div className="space-y-4 pb-2">
          {currentExercise.description && (
            <p className="text-sm leading-relaxed text-text-secondary">{currentExercise.description}</p>
          )}

          {activePrescription?.notes && (
            <div className="rounded-xl border border-space-border bg-space-soft p-3 text-sm text-text-primary">
              <strong>ملاحظة خاصة بالجلسة: </strong>
              {activePrescription.notes}
            </div>
          )}

          {currentExercise.instructions?.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-sm font-black text-text-primary">خطوات الأداء الصحيح</h4>
              <ol className="list-inside list-decimal space-y-1.5 text-sm text-text-secondary">
                {currentExercise.instructions.map((step, i) => (
                  <li key={i} className="leading-relaxed">
                    {step}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {(currentExercise.precautions?.length ?? 0) > 0 && (
            <div className="space-y-1 rounded-xl border border-warning-border bg-warning-soft p-3">
              <h4 className="text-sm font-bold text-warning-text">⚠️ تنبيهات للحماية</h4>
              {currentExercise.precautions?.map((p, i) => (
                <p key={i} className="text-sm text-warning-text">
                  {p}
                </p>
              ))}
            </div>
          )}

          {currentExercise.targetMuscles?.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {currentExercise.targetMuscles.map((m, i) => (
                <span
                  key={i}
                  className="rounded-full border border-border-default bg-bg-subtle px-2.5 py-0.5 text-xs font-semibold text-text-secondary"
                >
                  {m}
                </span>
              ))}
            </div>
          )}

          {currentExercise.videoUrl && (
            <div className="space-y-2 pt-2">
              <h4 className="text-sm font-bold text-text-primary">فيديو التمرين (يتطلب اتصالًا بالإنترنت)</h4>
              <div className="aspect-video w-full overflow-hidden rounded-2xl bg-black">
                <iframe
                  src={buildWorkoutVideoUrl(currentExercise.videoUrl, {
                    autoplay: false,
                    mute: workoutVideoMuted,
                    loop: workoutVideoLoop,
                  })}
                  title={currentExercise.name}
                  className="h-full w-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            </div>
          )}
        </div>
      </ResponsiveOverlay>

      {/* Exit & Swap Modals */}
      <PlayerModals
        showExitConfirm={showExitConfirm}
        onCloseExitConfirm={() => setShowExitConfirm(false)}
        onConfirmExit={finishSession}
        showSwapModal={showSwapModal}
        onCloseSwapModal={() => setShowSwapModal(false)}
        currentExerciseId={currentExercise.id}
        availableExercises={allAvailableExercises}
        onSelectSwapExercise={handleSwapExercise}
      />
    </div>
  );
};
