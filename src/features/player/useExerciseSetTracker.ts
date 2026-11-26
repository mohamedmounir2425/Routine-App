import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import type { SetTrackerState } from './workoutSessionStorage';
import { Routine, Exercise, ExercisePrescription, SessionExerciseItem } from '../../types';
import { sounds } from '../../utils/audio';

export type ExerciseMode = 'timed_sets' | 'pure_reps' | 'continuous';

interface UseExerciseSetTrackerProps {
  currentExercise: Exercise | undefined;
  currentIndex?: number;
  sessionItem?: SessionExerciseItem;
  routine: Routine;
  isMuted: boolean;
  isPaused?: boolean;
  isActive?: boolean;
  initialState?: SetTrackerState;
  prepSeconds?: number;
  voiceCoachEnabled: boolean;
  onExerciseComplete: () => void;
}

export function useExerciseSetTracker({
  currentExercise, currentIndex = 0, sessionItem, routine, isMuted,
  isPaused = false, isActive = true, initialState, prepSeconds = 3, voiceCoachEnabled, onExerciseComplete,
}: UseExerciseSetTrackerProps) {
  const presc = useMemo<ExercisePrescription | undefined>(() => sessionItem ? {
    exerciseId: sessionItem.exerciseId,
    sets: sessionItem.sets,
    reps: sessionItem.mode === 'reps' ? sessionItem.reps : undefined,
    durationSeconds: sessionItem.mode === 'duration' ? sessionItem.durationSeconds : undefined,
    holdSeconds: sessionItem.mode === 'duration' ? sessionItem.holdSeconds : undefined,
    restSeconds: sessionItem.restSeconds,
    sides: sessionItem.sides,
    notes: sessionItem.notes,
  } : routine.prescriptions?.[currentIndex]?.exerciseId === currentExercise?.id
    ? routine.prescriptions?.[currentIndex]
    : routine.prescriptions?.find(item => item.exerciseId === currentExercise?.id),
  [sessionItem, routine.prescriptions, currentIndex, currentExercise?.id]);

  const totalSets = Math.max(1, presc?.sets || 1);
  const hasSides = presc?.sides === 'each';
  const isTimed = Boolean(presc?.holdSeconds || presc?.durationSeconds);
  const exerciseMode: ExerciseMode = isTimed && (totalSets > 1 || hasSides || Boolean(presc?.holdSeconds))
    ? 'timed_sets'
    : presc?.reps && !isTimed ? 'pure_reps' : 'continuous';
  const targetHoldSeconds = presc?.holdSeconds || presc?.durationSeconds || 15;
  const [currentSet, setCurrentSet] = useState(initialState?.currentSet ?? 1);
  const [currentSide, setCurrentSide] = useState<'right' | 'left' | 'none'>(initialState?.currentSide ?? (hasSides ? 'right' : 'none'));
  const [setTimerRunning, setSetTimerRunning] = useState(initialState?.setTimerRunning ?? false);
  const [setTimeLeft, setSetTimeLeft] = useState(initialState?.setTimeLeft ?? targetHoldSeconds);
  const [readyCountdown, setReadyCountdown] = useState<number | null>(initialState ? initialState.readyCountdown : exerciseMode === 'continuous' ? prepSeconds : null);
  const [setRestTimeLeft, setSetRestTimeLeft] = useState(initialState?.setRestTimeLeft ?? 0);
  const itemKey = `${currentIndex}:${sessionItem?.itemId ?? currentExercise?.id}`;
  const initializedKey = useRef(itemKey);

  useEffect(() => {
    if (initializedKey.current === itemKey) return;
    initializedKey.current = itemKey;
    setCurrentSet(1);
    setCurrentSide(hasSides ? 'right' : 'none');
    setSetTimerRunning(false);
    setSetTimeLeft(targetHoldSeconds);
    setSetRestTimeLeft(0);
    setReadyCountdown(exerciseMode === 'continuous' ? prepSeconds : null);
  }, [itemKey, hasSides, targetHoldSeconds, exerciseMode, prepSeconds]);

  // Each preparation tick is cancellable: pause freezes its current count.
  useEffect(() => {
    if (readyCountdown === null || isPaused || !isActive) return;
    if (!isMuted) {
      if (readyCountdown > 0) sounds.playReadyTick(readyCountdown);
      else sounds.playGoChime();
    }
    const timer = setTimeout(() => {
      if (readyCountdown > 0) setReadyCountdown(readyCountdown - 1);
      else {
        setReadyCountdown(null);
        if (exerciseMode === 'timed_sets') setSetTimerRunning(true);
      }
    }, readyCountdown === 0 ? 600 : 1000);
    return () => clearTimeout(timer);
  }, [readyCountdown, isPaused, isActive, isMuted, exerciseMode]);

  const finishSet = useCallback(() => {
    setSetTimerRunning(false);
    if (!isMuted) sounds.playRestChime();
    if (hasSides && currentSide === 'right') {
      setCurrentSide('left');
      setSetTimeLeft(targetHoldSeconds);
      if (!isMuted && voiceCoachEnabled) sounds.speak('بدّل للجانب الآخر');
    } else if (currentSet < totalSets) {
      setCurrentSet(currentSet + 1);
      setCurrentSide(hasSides ? 'right' : 'none');
      setSetTimeLeft(targetHoldSeconds);
      setSetRestTimeLeft(Math.max(0, presc?.restSeconds ?? 0));
      if (!isMuted && voiceCoachEnabled) sounds.speak(`استعد للمجموعة ${currentSet + 1}`);
    } else onExerciseComplete();
  }, [isMuted, hasSides, currentSide, targetHoldSeconds, voiceCoachEnabled, currentSet, totalSets, onExerciseComplete, presc?.restSeconds]);

  useEffect(() => {
    if (setRestTimeLeft <= 0 || isPaused || !isActive) return;
    const timer = setTimeout(() => setSetRestTimeLeft(value => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [setRestTimeLeft, isPaused, isActive]);

  useEffect(() => {
    if (!setTimerRunning || isPaused || !isActive) return;
    // Keep transitions outside state updaters: StrictMode can replay updater functions.
    if (setTimeLeft <= 0) {
      finishSet();
      return;
    }
    const timer = setTimeout(() => {
      if (!isMuted && setTimeLeft <= 3) sounds.playCountdownTick();
      setSetTimeLeft(setTimeLeft - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [setTimerRunning, isPaused, isActive, setTimeLeft, isMuted, finishSet]);

  const handleStartSetHold = () => {
    if (isPaused || !isActive || setTimerRunning || readyCountdown !== null || setRestTimeLeft > 0) return;
    setSetTimeLeft(targetHoldSeconds);
    setReadyCountdown(prepSeconds);
  };

  const handleCompletePureRepSet = () => {
    if (isPaused || !isActive || setRestTimeLeft > 0) return;
    finishSet();
  };

  return {
    exerciseMode, currentSet, totalSets, currentSide, hasSides, presc,
    targetHoldSeconds, setTimeLeft, setTimerRunning, readyCountdown,
    handleStartSetHold, handleCompletePureRepSet,
    setRestTimeLeft, skipSetRest: () => setSetRestTimeLeft(0),
    skipPreparation: () => { setReadyCountdown(null); if (exerciseMode === 'timed_sets') setSetTimerRunning(true); },
  };
}
