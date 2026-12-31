import React from 'react';
import { RefreshCw, Play, Check, BookOpen, Plus } from 'lucide-react';
import { Exercise, Routine } from '../../../../types';
import { useExerciseSetTracker } from '../useExerciseSetTracker';
import { CircularTimer } from './CircularTimer';

interface PlayerExerciseInfoProps {
  currentExercise: Exercise;
  routine: Routine;
  currentIndex: number;
  totalExercises: number;
  timeLeft: number;
  onOpenSwapModal: () => void;
  onOpenInstructions?: () => void;
  hasAvailableExercises: boolean;
  setTracker: ReturnType<typeof useExerciseSetTracker>;
  isPaused?: boolean;
  onAddExerciseSeconds?: (sec: number) => void;
}

export const PlayerExerciseInfo: React.FC<PlayerExerciseInfoProps> = ({
  currentExercise,
  routine,
  currentIndex,
  totalExercises,
  timeLeft,
  onOpenSwapModal,
  onOpenInstructions,
  hasAvailableExercises,
  setTracker,
  isPaused = false,
  onAddExerciseSeconds,
}) => {
  const presc = setTracker.presc || routine.prescriptions?.find(p => p.exerciseId === currentExercise.id);

  const primaryTip =
    presc?.notes ||
    currentExercise.instructions?.[0] ||
    currentExercise.description ||
    'حافظ على التنفس الهادئ طوال الحركة';

  return (
    <div className="w-full flex-1 min-h-0 rounded-2xl border border-border-default bg-bg-surface shadow-[var(--shadow-card)] p-3 sm:p-4 flex flex-col justify-between gap-2">
      {/* Top Row: Exercise Number + Set/Side Prescription + Swap Button */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="px-3 py-1 rounded-xl border border-space-border bg-space-soft text-space-text text-xs font-black font-['Tajawal'] flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-space-primary animate-pulse" />
            <span>
              التمرين {currentIndex + 1} من {totalExercises}
            </span>
          </span>

          <span className="px-2.5 py-1 rounded-xl bg-bg-subtle border border-border-subtle text-text-secondary text-xs font-bold">
            المجموعة {setTracker.currentSet} من {setTracker.totalSets}
            {setTracker.hasSides
              ? ` • ${setTracker.currentSide === 'right' ? 'الجانب الأيمن' : 'الجانب الأيسر'}`
              : ''}
          </span>

          {setTracker.totalSets > 1 && (
            <div className="flex items-center gap-1" aria-label={`التقدم في المجموعات: ${setTracker.currentSet} من ${setTracker.totalSets}`}>
              {Array.from({ length: setTracker.totalSets }).map((_, i) => {
                const idx = i + 1;
                const done = idx < setTracker.currentSet;
                const current = idx === setTracker.currentSet;
                return (
                  <span
                    key={idx}
                    className={`h-2 rounded-full transition-all ${
                      current
                        ? 'w-5 bg-space-primary animate-pulse'
                        : done
                          ? 'w-2.5 bg-success-base'
                          : 'w-2 bg-border-strong'
                    }`}
                  />
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {hasAvailableExercises && (
            <button
              type="button"
              onClick={onOpenSwapModal}
              className="inline-flex min-h-10 items-center gap-1.5 px-3 py-1 rounded-xl border border-border-default bg-bg-subtle hover:text-space-text hover:border-space-border text-text-secondary text-xs font-bold transition-all shrink-0"
              title="استبدال هذا التمرين ببديل ألطف للظهر"
            >
              <RefreshCw className="w-3.5 h-3.5 text-space-text" />
              <span>استبدال</span>
            </button>
          )}
        </div>
      </div>

      {/* Middle Row: Title, Set Status & Circular Timer / Reps Badge */}
      <div className="flex items-center justify-between gap-3 py-1">
        <div className="text-right min-w-0 flex-1">
          <h2 className="font-black text-text-primary font-['Tajawal'] tracking-tight text-lg sm:text-2xl truncate">
            {currentExercise.arabicName}
          </h2>
          <p className="text-xs text-text-muted mt-0.5 truncate">{currentExercise.name}</p>

          {setTracker.exerciseMode === 'timed_sets' && (
            <div className="mt-2 flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-bold text-space-text bg-space-soft border border-space-border px-2.5 py-0.5 rounded-lg">
                {setTracker.hasSides
                  ? setTracker.currentSide === 'right'
                    ? 'الجانب الأيمن'
                    : 'الجانب الأيسر'
                  : `المجموعة ${setTracker.currentSet}`}
                {` • ثبات ${setTracker.targetHoldSeconds} ثانية`}
              </span>
              {!setTracker.setTimerRunning && setTracker.readyCountdown === null && (
                <button
                  type="button"
                  onClick={setTracker.handleStartSetHold}
                  className="min-h-10 px-3.5 py-1.5 rounded-xl bg-space-primary text-space-primary-fg font-black text-xs hover:bg-space-primary-hover active:scale-95 transition-all flex items-center gap-1.5 shadow-xs"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>
                    ابدأ{' '}
                    {setTracker.hasSides
                      ? setTracker.currentSide === 'right'
                        ? 'الجانب الأيمن'
                        : 'الجانب الأيسر'
                      : `المجموعة ${setTracker.currentSet}`}{' '}
                    ({setTracker.targetHoldSeconds}ث) ▶
                  </span>
                </button>
              )}
            </div>
          )}

          {setTracker.exerciseMode === 'pure_reps' && (
            <div className="mt-2 flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-bold text-space-text bg-space-soft border border-space-border px-2.5 py-0.5 rounded-lg">
                {presc?.reps ?? currentExercise.reps ?? 10} تكرار
                {setTracker.hasSides
                  ? ` • ${setTracker.currentSide === 'right' ? 'الجانب الأيمن أولًا' : 'الجانب الأيسر الآن'}`
                  : ' • نفّذ العدات بهدوء'}
              </span>
            </div>
          )}
        </div>

        {/* Counter Area: Circular Timer or Pure Reps Badge */}
        <div className="shrink-0 flex flex-col items-center gap-1.5">
          {setTracker.exerciseMode === 'pure_reps' ? (
            <div className="flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-bg-subtle border border-border-default text-center min-w-[116px]">
              <span className="text-4xl sm:text-5xl font-black font-mono text-space-text leading-none">
                {presc?.reps ?? currentExercise.reps ?? 10}
              </span>
              <span className="text-[10px] text-text-secondary font-bold">
                {setTracker.hasSides
                  ? `${setTracker.currentSide === 'right' ? 'يمين' : 'يسار'} (${setTracker.currentSet}/${setTracker.totalSets})`
                  : `عدات (${setTracker.currentSet}/${setTracker.totalSets})`}
              </span>
              <button
                type="button"
                onClick={setTracker.handleCompletePureRepSet}
                className="mt-1 min-h-10 px-3 py-1 rounded-xl bg-space-primary text-space-primary-fg text-xs font-black hover:bg-space-primary-hover active:scale-95 transition-all shadow-xs flex items-center justify-center gap-1"
              >
                <Check className="w-3.5 h-3.5 stroke-[3]" />
                <span>
                  {setTracker.hasSides && setTracker.currentSide === 'right'
                    ? 'تم الأيمن ✓'
                    : setTracker.currentSet === setTracker.totalSets
                      ? 'تم التمرين ✓'
                      : `تمت المجموعة ${setTracker.currentSet} ✓`}
                </span>
              </button>
            </div>
          ) : setTracker.exerciseMode === 'timed_sets' ? (
            <CircularTimer
              timeLeft={setTracker.setTimeLeft}
              totalTime={setTracker.targetHoldSeconds}
              readyCountdown={setTracker.readyCountdown}
              isPaused={isPaused || (!setTracker.setTimerRunning && setTracker.readyCountdown === null)}
              label={setTracker.hasSides ? (setTracker.currentSide === 'right' ? 'أيمن' : 'أيسر') : 'ثبات'}
            />
          ) : (
            <>
              <CircularTimer
                timeLeft={timeLeft}
                totalTime={currentExercise.durationSeconds ?? 60}
                readyCountdown={setTracker.readyCountdown}
                isPaused={isPaused}
                label="ثانية"
              />
              {onAddExerciseSeconds && setTracker.readyCountdown === null && !isPaused && (
                <button
                  type="button"
                  onClick={() => onAddExerciseSeconds(10)}
                  aria-label="إضافة 10 ثوانٍ للمؤقت"
                  className="flex min-h-8 items-center gap-0.5 px-2.5 py-0.5 rounded-lg bg-bg-subtle hover:bg-space-soft border border-border-default hover:border-space-border text-text-secondary hover:text-space-text text-[10px] font-bold transition-all active:scale-90"
                >
                  <Plus className="w-2.5 h-2.5" />
                  <span>10ث</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Bottom Summary Tip + Button to open full Movement Instructions Drawer */}
      <div className="flex items-center justify-between gap-2 rounded-xl bg-bg-subtle border border-border-subtle px-3 py-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="text-sm text-space-text shrink-0">💡</span>
          <p className="truncate text-xs text-text-secondary">{primaryTip}</p>
        </div>
        {onOpenInstructions && (
          <button
            type="button"
            onClick={onOpenInstructions}
            className="shrink-0 min-h-9 inline-flex items-center gap-1 rounded-xl bg-space-soft border border-space-border hover:bg-space-primary hover:text-space-primary-fg px-2.5 py-1 text-xs font-bold text-space-text transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>التفاصيل والشرح</span>
          </button>
        )}
      </div>
    </div>
  );
};
