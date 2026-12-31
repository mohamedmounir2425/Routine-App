import { useCallback, useEffect, useRef, useState } from 'react';
import { liveQuery } from 'dexie';
import { useLocation, useNavigate } from 'react-router-dom';
import { db } from '../../../db/database';
import type { StreakStats } from '../../../db/planQueries';
import type { Exercise, Routine, UserSettings, WeeklyScheduleItem, WorkoutLog } from '../../../types';
import { addExercise, calculateStreakStats, getTodayRoutine, loadHealthSnapshot, loadPlaybackExercises, saveWorkout, toggleHealthFavorite } from '../data/healthRepository';
import { getWorkoutOccurrences, isWorkoutAvailable, healthRows, localToday, migrateHealth, playbackForSession, recordTrainingExecution, newId, condenseRoutineForQuickMode } from '../data/trainingRepository';
import type { WorkoutOccurrence, TrainingSession } from '../../../types/health';
import { useCustomRoutines } from './useCustomRoutines';
import { useReminderScheduler } from './useReminderScheduler';

const emptyStreak: StreakStats = { currentStreak: 0, longestStreak: 0, lastWorkoutDate: null, totalWorkouts: 0, totalMinutes: 0, hasWorkedOutToday: false };

export function useHealthController(settings: UserSettings) {
  const inHealth = useLocation().pathname.startsWith('/health');
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [weeklySchedule, setWeeklySchedule] = useState<WeeklyScheduleItem[]>([]);
  const [workoutLogs, setWorkoutLogs] = useState<WorkoutLog[]>([]);
  const [todayRoutine, setTodayRoutine] = useState<Routine | null>(null);
  const [isRestDay, setIsRestDay] = useState(false);
  const [weeklyCompletion, setWeeklyCompletion] = useState<Record<number, boolean>>({});
  const [streakStats, setStreakStats] = useState(emptyStreak);
  const [activeOccurrence, setActiveOccurrence] = useState<WorkoutOccurrence | undefined>();
  const [activeSession, setActiveSession] = useState<TrainingSession | undefined>();
  const [activeRoutine, setActiveRoutine] = useState<Routine | null>(null);
  const [activeRoutineExercises, setActiveRoutineExercises] = useState<Exercise[]>([]);
  const [playbackLoading, setPlaybackLoading] = useState(false);
  const [pendingMissingExercisesConfirm, setPendingMissingExercisesConfirm] = useState<{
    missingCount: number;
    resolve: (proceed: boolean) => void;
  } | null>(null);
  const [pendingOccurrenceChoice, setPendingOccurrenceChoice] = useState<{
    routineName: string;
    due: WorkoutOccurrence[];
    resolve: (occurrenceId: string | 'extra' | null) => void;
  } | null>(null);
  const playbackRequest = useRef(0);
  const shortcutHandled = useRef(false);

  const askMissingExercisesConfirm = useCallback((missingCount: number) => {
    return new Promise<boolean>((resolve) => {
      setPendingMissingExercisesConfirm({
        missingCount,
        resolve: (proceed) => {
          setPendingMissingExercisesConfirm(null);
          resolve(proceed);
        },
      });
    });
  }, []);

  const askOccurrenceChoice = useCallback((routineName: string, due: WorkoutOccurrence[]) => {
    return new Promise<string | 'extra' | null>((resolve) => {
      setPendingOccurrenceChoice({
        routineName,
        due,
        resolve: (choice) => {
          setPendingOccurrenceChoice(null);
          resolve(choice);
        },
      });
    });
  }, []);

  const loadHealthData = useCallback(async () => {
    setLoadError(null);
    try {
      await migrateHealth();
      const snapshot = await loadHealthSnapshot();
      setExercises(snapshot.exercises); setRoutines(snapshot.routines);
      setWeeklySchedule(snapshot.weeklySchedule); setWorkoutLogs(snapshot.workoutLogs);
      setTodayRoutine(snapshot.todayRoutine); setIsRestDay(snapshot.isRestDay);
      setStreakStats(snapshot.streakStats); setWeeklyCompletion(snapshot.weeklyCompletion);
    } catch (error) {
      console.error('Health data could not be loaded:', error);
      setLoadError('تعذر تحميل مساحة الصحة. أعد المحاولة.');
    } finally { setIsLoading(false); }
  }, []);

  // A small reactive summary serves the navbar, directory and reminders.
  // Exercise-library failures must never prevent another space from opening.
  useEffect(() => {
    if (settings.enabledSpaces && !settings.enabledSpaces.includes('health')) return;
    const subscription = liveQuery(async () => ({ today: await getTodayRoutine(), streaks: await calculateStreakStats() })).subscribe({
      next: ({ today, streaks }) => { setTodayRoutine(today.routine); setIsRestDay(today.isRestDay); setStreakStats(streaks); },
      error: error => console.error('Health summary could not be loaded:', error),
    });
    return () => subscription.unsubscribe();
  }, [settings.enabledSpaces]);

  useEffect(() => { if (inHealth) void loadHealthData(); }, [inHealth, loadHealthData]);
  useReminderScheduler(settings);

  const startRoutinePlayback = useCallback(async (routine: Routine, options?: { quickMode?: boolean }) => {
    const request = ++playbackRequest.current;
    setPlaybackLoading(true); setActionError(null);
    try {
      const available = await loadPlaybackExercises();
      if (request !== playbackRequest.current) return;
      let selected = routine.exerciseIds.map(id => available.find(item => item.id === id)).filter((item): item is Exercise => !!item);
      setActiveOccurrence(undefined); setActiveSession(undefined);
      if (routine.trainingPlanId) {
        const plan = (await healthRows('plan')).find(p => p.id === routine.trainingPlanId);
        if(plan?.archived)throw new Error('الخطة مؤرشفة. أعدها من خططي أولًا.');
        const session = plan?.sessions.find(s => s.id === routine.planSessionId);
        if (!session) throw new Error('الجلسة لم تعد متاحة. افتح الخطة لإصلاحها.');
        const playback = playbackForSession(session, available);
        if (playback.missing.length) {
          setPlaybackLoading(false);
          const proceed = await askMissingExercisesConfirm(playback.missing.length);
          if (request !== playbackRequest.current || !proceed) return;
          setPlaybackLoading(true);
        }
        selected = playback.exercises; setActiveSession(session);
        const runs = await healthRows('run');
        const due = (await getWorkoutOccurrences(localToday())).filter(o => o.planId === plan!.id && o.sessionId === session.id && isWorkoutAvailable(o,runs.find(r=>r.id===o.runId),plan));
        let occurrence = routine.occurrenceId ? (await getWorkoutOccurrences(localToday())).find(o => o.id === routine.occurrenceId) : undefined;
        if (routine.occurrenceId && (!occurrence || !isWorkoutAvailable(occurrence,runs.find(r=>r.id===occurrence?.runId),plan))) throw new Error('الموعد غير مستحق الآن. يمكنك تشغيل جلسة إضافية من خططك.');
        if (!routine.occurrenceId && due.length) {
          setPlaybackLoading(false);
          const choice = await askOccurrenceChoice(routine.name, due);
          if (request !== playbackRequest.current || choice === null) return;
          setPlaybackLoading(true);
          occurrence = choice === 'extra' ? undefined : due.find(o => o.id === choice);
        }
        setActiveOccurrence(occurrence);
        routine = { ...routine, occurrenceId: occurrence?.id, trainingRunId: occurrence?.runId };
      }
      if (!selected.length) throw new Error('لا توجد تمارين متاحة لهذا الروتين.');
      if (options?.quickMode) {
        const condensed = condenseRoutineForQuickMode(routine, selected);
        routine = condensed.routine;
        selected = condensed.exercises;
      }
      if (request !== playbackRequest.current) return;
      setExercises(available); setActiveRoutine(routine); setActiveRoutineExercises(selected);
    } catch (error) {
      if (request === playbackRequest.current) setActionError(error instanceof Error ? error.message : 'تعذر بدء التمرين.');
    } finally { if (request === playbackRequest.current) setPlaybackLoading(false); }
  }, [askMissingExercisesConfirm, askOccurrenceChoice]);

  useEffect(() => {
    if (shortcutHandled.current || !todayRoutine || new URLSearchParams(window.location.search).get('action') !== 'start-today') return;
    shortcutHandled.current = true;
    void startRoutinePlayback(todayRoutine);
  }, [todayRoutine, startRoutinePlayback]);

  const customRoutines = useCustomRoutines(loadHealthData);
  const closePlayer = () => {
    playbackRequest.current += 1;
    setPlaybackLoading(false); setActiveRoutine(null); setActiveRoutineExercises([]); setActiveOccurrence(undefined); setActiveSession(undefined);
  };
  const handlePreviewSingleExercise = (exercise: Exercise) => {
    playbackRequest.current += 1;
    setPlaybackLoading(false); setActionError(null);
    setActiveRoutine({ id: `single-${exercise.id}`, name: exercise.arabicName, description: exercise.description,
      exerciseIds: [exercise.id], totalEstimatedMinutes: Math.ceil(exercise.durationSeconds / 60), level: 'gentle', tag: 'تمرين فردي' });
    setActiveRoutineExercises([exercise]);
  };

  useEffect(() => {
    if (!activeRoutine) return;
    const previous = document.body.style.overflow;
    window.scrollTo(0, 0); document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [activeRoutine]);

  const handleFinishWorkout = async (log: Omit<WorkoutLog, 'id'>) => {
    if (activeRoutine?.trainingPlanId) await recordTrainingExecution({ ...log, id: newId(),
      trainingPlanId: activeRoutine.trainingPlanId, trainingRunId: activeOccurrence?.runId,
      occurrenceId: activeOccurrence?.id, sessionSnapshot: activeSession }, activeOccurrence);
    else await saveWorkout(log);
    closePlayer(); await loadHealthData(); navigate('/health');
  };
  const handleToggleFavorite = async (id: string, isFavorite: boolean) => {
    await toggleHealthFavorite(id, isFavorite);
    setExercises(current => current.map(item => item.id === id ? { ...item, isFavorite } : item));
  };
  const handleAddExercise = async (draft: Omit<Exercise, 'id' | 'createdAt'>) => {
    const exercise = await addExercise(draft); setExercises(current => [exercise, ...current]); return exercise;
  };
  const refreshToday = async () => {
    const today = await getTodayRoutine(); setTodayRoutine(today.routine); setIsRestDay(today.isRestDay);
  };
  const handleUpdateScheduleDay = async (dayOfWeek: number, routineId: string | null) => {
    await db.weeklySchedule.put({ dayOfWeek, dayNameAr: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'][dayOfWeek], routineId });
    setWeeklySchedule(current => current.map(day => day.dayOfWeek === dayOfWeek ? { ...day, routineId } : day));
    await refreshToday();
  };
  const handleApplyPreset = async (preset: '3days' | '4days' | 'daily') => {
    const a = routines[0]?.id || null; const b = routines[1]?.id || a;
    const next: WeeklyScheduleItem[] = [
      { dayOfWeek: 6, dayNameAr: 'السبت', routineId: a }, { dayOfWeek: 0, dayNameAr: 'الأحد', routineId: null },
      { dayOfWeek: 1, dayNameAr: 'الاثنين', routineId: b }, { dayOfWeek: 2, dayNameAr: 'الثلاثاء', routineId: preset === 'daily' ? a : null },
      { dayOfWeek: 3, dayNameAr: 'الأربعاء', routineId: a }, { dayOfWeek: 4, dayNameAr: 'الخميس', routineId: preset === '3days' ? null : b },
      { dayOfWeek: 5, dayNameAr: 'الجمعة', routineId: preset === 'daily' ? b : null },
    ];
    await db.transaction('rw', db.weeklySchedule, async () => { await db.weeklySchedule.clear(); await db.weeklySchedule.bulkAdd(next); });
    setWeeklySchedule(next); await refreshToday();
  };

  return { isLoading, loadError, actionError, setActionError, playbackLoading,
    pendingMissingExercisesConfirm, pendingOccurrenceChoice,
    exercises, routines, weeklySchedule, workoutLogs, todayRoutine, isRestDay, weeklyCompletion, streakStats,
    activeRoutine, activeRoutineExercises, closePlayer, startRoutinePlayback,
    handlePreviewSingleExercise, handleFinishWorkout, handleToggleFavorite, handleAddExercise,
    handleUpdateScheduleDay, handleApplyPreset, loadHealthData,
    miniRescueRoutine: routines.find(routine => routine.isMiniRescue) || routines[routines.length - 1] || null,
    ...customRoutines };
}
