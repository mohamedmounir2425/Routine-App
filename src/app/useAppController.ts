import { useState, useEffect } from 'react';
import { liveQuery } from 'dexie';
import {
  initializeDatabase,
  db,
  getTodayRoutine,
  calculateStreakStats,
  getWeeklyCompletionStatus,
  StreakStats,
} from '../db';
import {
  Exercise,
  Routine,
  WeeklyScheduleItem,
  WorkoutLog,
  UserSettings,
  SessionExerciseItem,
  WorkoutOccurrence,
} from '../types';
import { DEFAULT_USER_SETTINGS, INITIAL_WEEKLY_SCHEDULE } from '../db/seedData';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { syncSingleWorkoutLog } from '../db/syncEngine';
import { ensurePlanStructure, getDayHealthScheduleStatus } from '../db/healthPlanService';
import { getLocalDateString } from '../utils/dateUtils';
import { useAppTheme } from './useAppTheme';
import { useCustomRoutines } from './useCustomRoutines';
import { StartRoutineOptions } from '../features/planner/PlannerPage';
import {
  loadActiveSessionState,
  clearActiveSessionState,
  ActiveWorkoutSessionState,
  WORKOUT_SESSION_CHANGED,
} from '../features/player/workoutSessionStorage';

export interface SessionDetailsTarget {
  routine: Routine;
  sessionId?: string;
  sessionName?: string;
  sessionItems?: SessionExerciseItem[];
  options?: StartRoutineOptions;
}

export interface ActivePlaybackContext {
  initialSessionState?: ActiveWorkoutSessionState;
  sessionId?: string;
  sessionName?: string;
  sessionItems: SessionExerciseItem[];
  scheduleId?: string;
  occurrenceId?: string;
  enrollmentId?: string;
  isAdHoc?: boolean;
  dueOccurrencesToday: WorkoutOccurrence[];
}

export interface MissingExerciseWarningState {
  routine: Routine;
  options?: StartRoutineOptions;
  availableExercises: Exercise[];
  availableItems: SessionExerciseItem[];
  missingExerciseIds: string[];
}

export function useAppController() {
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isTvMode, setIsTvMode] = useState<boolean>(false);

  // Data states
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [weeklySchedule, setWeeklySchedule] = useState<WeeklyScheduleItem[]>([]);
  const [workoutLogs, setWorkoutLogs] = useState<WorkoutLog[]>([]);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_USER_SETTINGS);
  const [todayRoutine, setTodayRoutine] = useState<Routine | null>(null);
  const [isRestDay, setIsRestDay] = useState<boolean>(false);
  const [weeklyCompletion, setWeeklyCompletion] = useState<{ [dayOfWeek: number]: boolean }>({});
  const [streakStats, setStreakStats] = useState<StreakStats>({
    currentStreak: 0,
    longestStreak: 0,
    lastWorkoutDate: null,
    totalWorkouts: 0,
    totalMinutes: 0,
    hasWorkedOutToday: false,
  });

  // Planner sub-tab
  const [plannerSubTab, setPlannerSubTab] = useState<'prescribed' | 'custom'>('prescribed');

  // Active workout player state
  const [activeRoutine, setActiveRoutine] = useState<Routine | null>(null);
  const [activeRoutineExercises, setActiveRoutineExercises] = useState<Exercise[]>([]);
  const [activePlaybackContext, setActivePlaybackContext] = useState<ActivePlaybackContext>({
    sessionItems: [],
    dueOccurrencesToday: [],
  });
  const [missingExerciseWarning, setMissingExerciseWarning] = useState<MissingExerciseWarningState | null>(null);

  // Session Details & Resumption state
  const [sessionDetailsTarget, setSessionDetailsTarget] = useState<SessionDetailsTarget | null>(null);
  const [activeResumableSession, setActiveResumableSession] = useState<ActiveWorkoutSessionState | null>(() => loadActiveSessionState());

  // Periodically refresh active resumable session on focus / visibility
  useEffect(() => {
    const checkActiveSession = () => {
      setActiveResumableSession(loadActiveSessionState());
    };
    window.addEventListener('focus', checkActiveSession);
    window.addEventListener(WORKOUT_SESSION_CHANGED, checkActiveSession);
    document.addEventListener('visibilitychange', checkActiveSession);
    return () => {
      window.removeEventListener('focus', checkActiveSession);
      window.removeEventListener(WORKOUT_SESSION_CHANGED, checkActiveSession);
      document.removeEventListener('visibilitychange', checkActiveSession);
    };
  }, []);

  // PWA install prompt
  const [deferredPrompt, setDeferredPrompt] = useState<{
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
  } | null>(null);

  // Theme hook
  const { theme, setTheme, handleToggleTheme, handleSetTheme } = useAppTheme(settings, setSettings);

  useEffect(() => {
    const subscription = liveQuery(() => db.settings.get('current_settings')).subscribe({
      next: current => {
        if (current) {
          setSettings(current);
          if (current.theme) setTheme(current.theme);
        }
      },
      error: error => console.error('Settings subscription failed:', error),
    });
    return () => subscription.unsubscribe();
  }, [setTheme]);

  // Custom routines hook
  const {
    isRoutineBuilderOpen,
    setIsRoutineBuilderOpen,
    editingRoutine,
    setEditingRoutine,
    handleOpenCreateRoutine,
    handleOpenEditRoutine,
    handleSaveCustomRoutine,
    handleDeleteCustomRoutine,
  } = useCustomRoutines(async () => {
    await loadAppData();
  });

  // Lock body scroll when player is open
  useEffect(() => {
    if (activeRoutine) {
      window.scrollTo(0, 0);
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [activeRoutine]);

  // Load and refresh all data
  const loadAppData = async () => {
    setLoadError(null);
    try {
      await initializeDatabase();

      const [
        allEx,
        allRoutines,
        allSchedule,
        allLogs,
        userSettings,
        todayInfo,
        streaks,
        weeklyStatus,
      ] = await Promise.all([
        db.exercises.toArray(),
        db.routines.toArray(),
        db.weeklySchedule.toArray(),
        db.workoutLogs.orderBy('completedAt').reverse().toArray(),
        db.settings.get('current_settings'),
        getTodayRoutine(),
        calculateStreakStats(),
        getWeeklyCompletionStatus(),
      ]);

      setExercises(allEx);
      setRoutines(allRoutines);
      setWeeklySchedule(allSchedule.length > 0 ? allSchedule : INITIAL_WEEKLY_SCHEDULE);
      setWorkoutLogs(allLogs);
      if (userSettings) {
        setSettings(userSettings);
        if (userSettings.theme) {
          setTheme(userSettings.theme);
        }
      }
      setTodayRoutine(todayInfo.routine);
      setIsRestDay(todayInfo.isRestDay);
      setStreakStats(streaks);
      setWeeklyCompletion(weeklyStatus);

      // Check shortcut query param
      const params = new URLSearchParams(window.location.search);
      if (params.get('action') === 'start-today') {
        const target = todayInfo.routine || allRoutines[0];
        if (target) {
          void startRoutinePlayback(target, undefined, allEx);
        }
      }
    } catch (err) {
      console.error('Error loading app data:', err);
      setLoadError('تعذر تحميل بيانات التطبيق. تأكد من السماح بالتخزين المحلي ثم أعد المحاولة.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadAppData();

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as unknown as {
        prompt: () => Promise<void>;
        userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
      });
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  const handleInstallPwa = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setDeferredPrompt(null);
      }
    }
  };

  const launchPlayerWithResolvedItems = async (
    normalizedRoutine: Routine,
    sessionId: string | undefined,
    sessionName: string | undefined,
    resolvedExercises: Exercise[],
    resolvedItems: SessionExerciseItem[],
    options?: StartRoutineOptions
  ) => {
    if (resolvedExercises.length === 0) return;

    let dueOccurrencesToday: WorkoutOccurrence[] = [];
    try {
      const todayStatus = await getDayHealthScheduleStatus(getLocalDateString());
      dueOccurrencesToday = todayStatus.dueOccurrences;
    } catch {
      dueOccurrencesToday = [];
    }

    const isAdHoc =
      options?.isAdHoc !== undefined ? options.isAdHoc : !options?.occurrenceId && !options?.scheduleId;

    setActivePlaybackContext({
      sessionId,
      sessionName,
      sessionItems: resolvedItems,
      scheduleId: options?.scheduleId,
      occurrenceId: options?.occurrenceId,
      enrollmentId: options?.enrollmentId || normalizedRoutine.enrollment?.enrollmentId,
      isAdHoc,
      dueOccurrencesToday,
    });
    setActiveRoutine(normalizedRoutine);
    setActiveRoutineExercises(resolvedExercises);
  };

  const startRoutinePlayback = async (
    routine: Routine,
    options?: StartRoutineOptions,
    exList: Exercise[] = exercises
  ) => {
    const normalized = ensurePlanStructure(routine, exList);
    const targetSession =
      (options?.sessionId && normalized.sessions?.find(s => s.id === options.sessionId)) ||
      normalized.sessions?.[0];

    const sessionItems: SessionExerciseItem[] =
      targetSession && targetSession.items.length > 0
        ? targetSession.items
        : normalized.exerciseIds.map((exId, idx) => ({
            itemId: `${normalized.id}:item-${idx + 1}`,
            exerciseId: exId,
            sets: 1,
            mode: 'duration',
            durationSeconds:
              normalized.customExerciseConfigs?.[exId]?.durationSeconds || 45,
            restSeconds:
              normalized.customExerciseConfigs?.[exId]?.restAfterSeconds ?? 15,
          }));

    const availableExercises: Exercise[] = [];
    const availableItems: SessionExerciseItem[] = [];
    const missingExerciseIds: string[] = [];

    for (const item of sessionItems) {
      const ex = exList.find(e => e.id === item.exerciseId);
      if (ex) {
        availableExercises.push(ex);
        availableItems.push(item);
      } else {
        missingExerciseIds.push(item.exerciseId);
      }
    }

    if (missingExerciseIds.length > 0) {
      setMissingExerciseWarning({
        routine: normalized,
        options,
        availableExercises,
        availableItems,
        missingExerciseIds,
      });
      return;
    }

    await launchPlayerWithResolvedItems(
      normalized,
      targetSession?.id,
      options?.sessionName || targetSession?.name,
      availableExercises,
      availableItems,
      options
    );
  };

  const handleContinueWithAvailableExercises = async () => {
    if (!missingExerciseWarning) return;
    const { routine, options, availableExercises, availableItems } = missingExerciseWarning;
    const targetSession =
      (options?.sessionId && routine.sessions?.find(s => s.id === options.sessionId)) ||
      routine.sessions?.[0];
    setMissingExerciseWarning(null);
    await launchPlayerWithResolvedItems(
      routine,
      targetSession?.id,
      options?.sessionName || targetSession?.name,
      availableExercises,
      availableItems,
      options
    );
  };

  const handleFixRoutineMissingExercises = () => {
    if (!missingExerciseWarning) return;
    const targetRoutine = missingExerciseWarning.routine;
    setMissingExerciseWarning(null);
    handleOpenEditRoutine(targetRoutine);
  };

  const handlePreviewSingleExercise = (exercise: Exercise) => {
    const singleRoutine: Routine = {
      id: `single-${exercise.id}`,
      name: exercise.arabicName,
      description: exercise.description,
      exerciseIds: [exercise.id],
      totalEstimatedMinutes: Math.max(1, Math.ceil((exercise.durationSeconds || 45) / 60)),
      level: 'gentle',
      tag: 'تمرين فردي',
    };
    setActivePlaybackContext({
      sessionId: 'single-session',
      sessionName: exercise.arabicName,
      sessionItems: [
        {
          itemId: `single-item-${exercise.id}`,
          exerciseId: exercise.id,
          sets: exercise.sets || 1,
          mode: exercise.reps && !exercise.durationSeconds ? 'reps' : 'duration',
          reps: exercise.reps,
          durationSeconds: exercise.durationSeconds || 45,
          restSeconds: exercise.restAfterSeconds ?? 15,
        },
      ],
      isAdHoc: true,
      dueOccurrencesToday: [],
    });
    setActiveRoutine(singleRoutine);
    setActiveRoutineExercises([exercise]);
  };

  const handleOpenSessionDetails = (routine: Routine, options?: StartRoutineOptions) => {
    const normalized = ensurePlanStructure(routine, exercises);
    const targetSession =
      (options?.sessionId && normalized.sessions?.find(s => s.id === options.sessionId)) ||
      normalized.sessions?.[0];
    const items =
      targetSession?.items && targetSession.items.length > 0
        ? targetSession.items
        : normalized.exerciseIds.map((exId, idx) => ({
            itemId: `${normalized.id}:item-${idx + 1}`,
            exerciseId: exId,
            sets: 1,
            mode: 'duration' as const,
            durationSeconds: normalized.customExerciseConfigs?.[exId]?.durationSeconds || 30,
            restSeconds: normalized.customExerciseConfigs?.[exId]?.restAfterSeconds ?? 15,
          }));

    setSessionDetailsTarget({
      routine: normalized,
      sessionId: targetSession?.id,
      sessionName: options?.sessionName || targetSession?.name,
      sessionItems: items,
      options,
    });
  };

  const handleCloseSessionDetails = () => {
    setSessionDetailsTarget(null);
  };

  const handleDiscardActiveSession = () => {
    clearActiveSessionState();
    setActiveResumableSession(null);
  };

  const handleResumeActiveSession = async () => {
    const state = loadActiveSessionState();
    if (!state) return;
    const targetRoutine = state.routineSnapshot || routines.find(r => r.id === state.routineId) || (await db.routines.get(state.routineId));
    if (!targetRoutine) {
      clearActiveSessionState();
      setActiveResumableSession(null);
      return;
    }
    if (state.runId && await db.workoutLogs.get(`log-${state.runId}`)) {
      handleDiscardActiveSession();
      return;
    }
    if (state.exercises?.length && state.sessionItems?.length) {
      setActivePlaybackContext({ sessionId: state.sessionId, sessionName: state.sessionName,
        sessionItems: state.sessionItems, scheduleId: state.scheduleId, occurrenceId: state.occurrenceId,
        enrollmentId: state.enrollmentId, isAdHoc: state.isAdHoc, dueOccurrencesToday: [], initialSessionState: state });
      setActiveRoutine(targetRoutine);
      setActiveRoutineExercises(state.exercises);
      return;
    }
    await startRoutinePlayback(targetRoutine, {
      sessionId: state.sessionId,
      sessionName: state.sessionName,
      scheduleId: state.scheduleId,
      occurrenceId: state.occurrenceId,
      enrollmentId: state.enrollmentId,
      isAdHoc: state.isAdHoc,
    });
    setActivePlaybackContext(context => ({ ...context, initialSessionState: state }));
  };

  const handleFinishWorkout = async (logData: Omit<WorkoutLog, 'id'>) => {
    const sessionRun = loadActiveSessionState();
    const newLog: WorkoutLog = {
      ...logData,
      id: `log-${sessionRun?.runId || crypto.randomUUID()}`,
      localDate: logData.localDate || getLocalDateString(),
    };

    const existingLog = await db.workoutLogs.get(newLog.id);
    if (!existingLog) await db.workoutLogs.add(newLog);
    clearActiveSessionState();
    setActiveResumableSession(null);

    if (isSupabaseConfigured()) {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session?.user) {
          void syncSingleWorkoutLog(session.user.id, existingLog || newLog);
        }
      });
    }

    setActiveRoutine(null);
    setActiveRoutineExercises([]);
    await loadAppData();
    // Note: No forced navigate('/progress') so user stays in context
  };

  const handleToggleFavorite = async (id: string, isFav: boolean) => {
    await db.exercises.update(id, { isFavorite: isFav });
    setExercises(prev => prev.map(e => (e.id === id ? { ...e, isFavorite: isFav } : e)));
  };

  const handleAddExercise = async (newEx: Exercise | Omit<Exercise, 'id' | 'createdAt'>) => {
    const ex: Exercise = {
      ...newEx,
      id: 'id' in newEx && newEx.id ? newEx.id : `custom-ex-${Date.now()}`,
      createdAt: 'createdAt' in newEx && newEx.createdAt ? newEx.createdAt : new Date().toISOString(),
    };
    await db.exercises.put(ex);
    setExercises(prev => [ex, ...prev.filter(item => item.id !== ex.id)]);
  };

  const handleUpdateScheduleDay = async (dayOfWeek: number, routineId: string | null) => {
    await db.weeklySchedule.put({
      dayOfWeek,
      dayNameAr: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'][dayOfWeek],
      routineId,
    });
    setWeeklySchedule(prev => prev.map(s => (s.dayOfWeek === dayOfWeek ? { ...s, routineId } : s)));
    const todayInfo = await getTodayRoutine();
    setTodayRoutine(todayInfo.routine);
    setIsRestDay(todayInfo.isRestDay);
  };

  const handleApplyPreset = async (presetType: '3days' | '4days' | 'daily') => {
    const rotA = routines[0]?.id || null;
    const rotB = routines[1]?.id || rotA;

    const newSchedule: WeeklyScheduleItem[] = [
      { dayOfWeek: 6, dayNameAr: 'السبت', routineId: rotA },
      { dayOfWeek: 0, dayNameAr: 'الأحد', routineId: null },
      { dayOfWeek: 1, dayNameAr: 'الاثنين', routineId: rotB },
      { dayOfWeek: 2, dayNameAr: 'الثلاثاء', routineId: presetType === 'daily' ? rotA : null },
      { dayOfWeek: 3, dayNameAr: 'الأربعاء', routineId: rotA },
      {
        dayOfWeek: 4,
        dayNameAr: 'الخميس',
        routineId: presetType === '4days' || presetType === 'daily' ? rotB : null,
      },
      { dayOfWeek: 5, dayNameAr: 'الجمعة', routineId: presetType === 'daily' ? rotB : null },
    ];

    await db.weeklySchedule.clear();
    await db.weeklySchedule.bulkAdd(newSchedule);
    setWeeklySchedule(newSchedule);

    const todayInfo = await getTodayRoutine();
    setTodayRoutine(todayInfo.routine);
    setIsRestDay(todayInfo.isRestDay);
  };

  const handleUpdateSettings = async (newSettings: UserSettings) => {
    await db.settings.put(newSettings);
    setSettings(newSettings);
  };

  const miniRescueRoutine =
    routines.find(r => r.isMiniRescue) || routines[routines.length - 1] || null;

  return {
    isLoading,
    loadError,
    isTvMode,
    setIsTvMode,
    exercises,
    routines,
    weeklySchedule,
    workoutLogs,
    settings,
    todayRoutine,
    isRestDay,
    weeklyCompletion,
    streakStats,
    isRoutineBuilderOpen,
    setIsRoutineBuilderOpen,
    editingRoutine,
    setEditingRoutine,
    plannerSubTab,
    setPlannerSubTab,
    activeRoutine,
    setActiveRoutine,
    activeRoutineExercises,
    setActiveRoutineExercises,
    activePlaybackContext,
    missingExerciseWarning,
    setMissingExerciseWarning,
    handleContinueWithAvailableExercises,
    handleFixRoutineMissingExercises,
    sessionDetailsTarget,
    setSessionDetailsTarget,
    activeResumableSession,
    handleOpenSessionDetails,
    handleCloseSessionDetails,
    handleResumeActiveSession,
    handleDiscardActiveSession,
    deferredPrompt,
    theme,
    handleToggleTheme,
    handleSetTheme,
    handleInstallPwa,
    startRoutinePlayback,
    handlePreviewSingleExercise,
    handleFinishWorkout,
    handleToggleFavorite,
    handleAddExercise,
    handleUpdateScheduleDay,
    handleApplyPreset,
    handleUpdateSettings,
    handleSaveCustomRoutine,
    handleDeleteCustomRoutine,
    handleOpenCreateRoutine,
    handleOpenEditRoutine,
    loadAppData,
    miniRescueRoutine,
  };
}
