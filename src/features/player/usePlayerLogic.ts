import { useState, useEffect, useRef, useCallback } from 'react';
import { Routine, Exercise, SessionExerciseItem } from '../../types';
import { sounds } from '../../utils/audio';
import { useExerciseSetTracker } from './useExerciseSetTracker';
import { saveActiveSessionState, ActiveWorkoutSessionState } from './workoutSessionStorage';

export type PlayerPhase = 'exercise' | 'rest' | 'completed';
interface UsePlayerLogicProps {
  routine: Routine;
  exercises: Exercise[];
  sessionId?: string;
  sessionName?: string;
  sessionItems?: SessionExerciseItem[];
  occurrenceId?: string;
  scheduleId?: string;
  enrollmentId?: string;
  isAdHoc?: boolean;
  initialSessionState?: ActiveWorkoutSessionState | null;
  defaultRestSeconds?: number;
  soundEnabled?: boolean;
  voiceCoachEnabled?: boolean;
  workoutVideoAutoplay?: boolean;
  prepSeconds?: number;
}

export function usePlayerLogic({
  routine, exercises, sessionId, sessionName, sessionItems, occurrenceId, scheduleId,
  enrollmentId, isAdHoc, initialSessionState, defaultRestSeconds = 15,
  soundEnabled = true, voiceCoachEnabled = true, workoutVideoAutoplay = true, prepSeconds = 3,
}: UsePlayerLogicProps) {
  const [runId] = useState(() => initialSessionState?.runId || crypto.randomUUID());
  const initialIndex = Math.max(0, Math.min(initialSessionState?.currentIndex ?? 0, exercises.length - 1));
  const [sessionExercises, setSessionExercises] = useState<Exercise[]>(() => initialSessionState?.exercises || exercises);
  const [activeItems, setActiveItems] = useState<SessionExerciseItem[]>(() => initialSessionState?.sessionItems || sessionItems || routine.sessions?.[0]?.items || []);
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [phase, setPhase] = useState<PlayerPhase>(initialSessionState?.phase || 'exercise');
  const [timeLeft, setTimeLeft] = useState(initialSessionState?.timeLeft ?? (sessionItems?.[initialIndex]?.durationSeconds || exercises[initialIndex]?.durationSeconds || 60));
  const [restTimeLeft, setRestTimeLeft] = useState(initialSessionState?.restTimeLeft ?? defaultRestSeconds);
  const [isPaused, setIsPaused] = useState(Boolean(initialSessionState));
  const [isMuted, setIsMuted] = useState(!soundEnabled);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showSwapModal, setShowSwapModal] = useState(false);
  const [totalElapsedTime, setTotalElapsedTime] = useState(initialSessionState?.totalElapsedTime ?? 0);
  const [completedIndices, setCompletedIndices] = useState<number[]>(() => (initialSessionState?.completedIndices || []).filter(index => index < exercises.length));
  const [sessionPersistError, setSessionPersistError] = useState(false);
  const currentExercise = sessionExercises[currentIndex];
  const nextExercise = sessionExercises[currentIndex + 1];
  const currentSessionItem = activeItems[currentIndex];
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const transitionedItemRef = useRef<string | null>(initialSessionState?.phase === 'rest' ? `${initialIndex}:${currentExercise?.id}` : null);
  const playbackPaused = isPaused || showExitConfirm || showSwapModal;
  const itemKey = `${currentIndex}:${currentExercise?.id}`;
  const initializedKey = useRef(itemKey);

  const startNextExercise = useCallback(() => {
    if (currentIndex < sessionExercises.length - 1) setCurrentIndex(currentIndex + 1);
    else setPhase('completed');
  }, [currentIndex, sessionExercises.length]);

  const handleExerciseFinish = useCallback(() => {
    const key = `${currentIndex}:${currentExercise?.id}`;
    if (transitionedItemRef.current === key) return;
    transitionedItemRef.current = key;
    setCompletedIndices(prev => prev.includes(currentIndex) ? prev : [...prev, currentIndex]);
    if (currentIndex >= sessionExercises.length - 1) { setPhase('completed'); return; }
    const restSec = currentSessionItem?.restSeconds ?? currentExercise?.restAfterSeconds ?? defaultRestSeconds;
    if (restSec <= 0) { startNextExercise(); return; }
    setPhase('rest');
    setRestTimeLeft(restSec);
    if (!isMuted) {
      sounds.playRestChime();
      if (voiceCoachEnabled && nextExercise) sounds.speak(`استراحة. التمرين التالي: ${nextExercise.arabicName || nextExercise.name}`);
    }
  }, [currentIndex, currentExercise?.id, currentExercise?.restAfterSeconds, sessionExercises.length,
    currentSessionItem?.restSeconds, defaultRestSeconds, isMuted, voiceCoachEnabled, nextExercise, startNextExercise]);

  const setTracker = useExerciseSetTracker({
    currentExercise, currentIndex, sessionItem: currentSessionItem, routine, isMuted,
    isPaused: playbackPaused, isActive: phase === 'exercise', voiceCoachEnabled,
    initialState: initialSessionState?.tracker, prepSeconds, onExerciseComplete: handleExerciseFinish,
  });

  useEffect(() => {
    if (initializedKey.current === itemKey) return;
    initializedKey.current = itemKey;
    setTimeLeft(currentSessionItem?.durationSeconds || currentExercise?.durationSeconds || 60);
    setPhase('exercise');
    transitionedItemRef.current = null;
  }, [itemKey, currentSessionItem?.durationSeconds, currentExercise?.durationSeconds]);

  useEffect(() => {
    if (!iframeRef.current?.contentWindow) return;
    const func = playbackPaused || phase !== 'exercise' ? 'pauseVideo' : workoutVideoAutoplay ? 'playVideo' : 'pauseVideo';
    iframeRef.current.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args: '' }), new URL(iframeRef.current.src).origin);
  }, [playbackPaused, phase, workoutVideoAutoplay]);

  useEffect(() => {
    if (phase === 'completed' || playbackPaused) return;
    const timer = setInterval(() => setTotalElapsedTime(value => value + 1), 1000);
    return () => clearInterval(timer);
  }, [phase, playbackPaused]);

  useEffect(() => {
    if (phase === 'completed' || playbackPaused) return;
    if (phase === 'exercise' && (setTracker.exerciseMode !== 'continuous' || setTracker.readyCountdown !== null)) return;
    const remaining = phase === 'rest' ? restTimeLeft : timeLeft;
    if (remaining <= 0) {
      if (phase === 'rest') startNextExercise(); else handleExerciseFinish();
      return;
    }
    const timer = setTimeout(() => {
      if (!isMuted) {
        if (phase === 'exercise' && remaining === 11 && voiceCoachEnabled) sounds.speak('متبقي عشر ثوانٍ');
        else if (remaining <= 3) sounds.playCountdownTick();
      }
      if (phase === 'rest') setRestTimeLeft(remaining - 1); else setTimeLeft(remaining - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [phase, playbackPaused, timeLeft, restTimeLeft, setTracker.exerciseMode, setTracker.readyCountdown,
    isMuted, voiceCoachEnabled, startNextExercise, handleExerciseFinish]);

  const { currentSet, currentSide, setTimeLeft: groupTimeLeft, setTimerRunning, readyCountdown, setRestTimeLeft: groupRestTimeLeft } = setTracker;
  useEffect(() => {
    const success = saveActiveSessionState({
      runId, routineId: routine.id, routineName: routine.name, routineSnapshot: routine,
      exercises: sessionExercises, sessionItems: activeItems, sessionId, sessionName,
      occurrenceId, scheduleId, enrollmentId, isAdHoc, currentIndex, phase, timeLeft,
      restTimeLeft, totalElapsedTime, completedIndices,
      tracker: { currentSet, currentSide, setTimeLeft: groupTimeLeft, setTimerRunning, readyCountdown, setRestTimeLeft: groupRestTimeLeft },
    });
    setSessionPersistError(!success);
  }, [runId, routine, sessionExercises, activeItems, sessionId, sessionName, occurrenceId, scheduleId,
    enrollmentId, isAdHoc, currentIndex, phase, timeLeft, restTimeLeft, totalElapsedTime,
    completedIndices, currentSet, currentSide, groupTimeLeft, setTimerRunning, readyCountdown, groupRestTimeLeft]);

  useEffect(() => {
    const pauseOnHidden = () => { if (document.visibilityState === 'hidden') setIsPaused(true); };
    const pauseOnPageHide = () => setIsPaused(true);
    document.addEventListener('visibilitychange', pauseOnHidden);
    window.addEventListener('pagehide', pauseOnPageHide);
    return () => {
      document.removeEventListener('visibilitychange', pauseOnHidden);
      window.removeEventListener('pagehide', pauseOnPageHide);
    };
  }, []);

  const handleSwapExercise = (newEx: Exercise) => {
    setSessionExercises(list => list.map((ex, index) => index === currentIndex ? newEx : ex));
    setActiveItems(list => list.map((item, index) => index === currentIndex
      ? { ...item, exerciseId: newEx.id, itemId: `${item.itemId}:swap:${newEx.id}` } : item));
    setCompletedIndices(list => list.filter(index => index !== currentIndex));
    setShowSwapModal(false);
    setIsPaused(true);
  };
  const handlePrev = () => { if (currentIndex > 0) setCurrentIndex(value => value - 1); };
  const handleSkip = () => {
    if (currentIndex < sessionExercises.length - 1) setCurrentIndex(value => value + 1);
    else setPhase('completed');
  };
  const handleFinishEarlyPartial = () => { setShowExitConfirm(false); setPhase('completed'); };
  const handleAddExerciseSeconds = (sec: number) => {
    if (phase === 'exercise' && setTracker.exerciseMode === 'continuous') setTimeLeft(value => Math.max(0, value + sec));
  };
  const formatTime = (seconds: number) => `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
  const progressPercent = sessionExercises.length ? completedIndices.length / sessionExercises.length * 100 : 0;

  return {
    runId, sessionExercises, activeItems, currentSessionItem, currentIndex, phase, timeLeft, restTimeLeft,
    isPaused: playbackPaused, setIsPaused, isMuted, setIsMuted, showExitConfirm, setShowExitConfirm,
    showSwapModal, setShowSwapModal, totalElapsedTime, currentExercise, nextExercise, progressPercent,
    iframeRef, handlePrev, handleSkip, handleSkipRest: startNextExercise,
    handleAddRestSeconds: (seconds: number) => setRestTimeLeft(value => Math.max(0, value + seconds)),
    handleAddExerciseSeconds, handleSwapExercise, handleFinishEarlyPartial,
    completedExercisesCount: completedIndices.length, completedIndices, formatTime, setTracker, sessionPersistError,
  };
}
