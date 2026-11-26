import { workspaceStorage } from '../../db/workspaceScope';
import { getLocalDateString } from '../../utils/dateUtils';
import type { Exercise, Routine, SessionExerciseItem } from '../../types';

export const WORKOUT_SESSION_STORAGE_KEY = 'active_workout_session_v1';
export const WORKOUT_SESSION_CHANGED = 'health-workout-session-changed';

export interface SetTrackerState {
  currentSet: number;
  currentSide: 'right' | 'left' | 'none';
  setTimeLeft: number;
  setTimerRunning: boolean;
  readyCountdown: number | null;
  setRestTimeLeft: number;
}

export interface ActiveWorkoutSessionState {
  runId?: string;
  routineId: string;
  routineName: string;
  routineSnapshot?: Routine;
  exercises?: Exercise[];
  sessionItems?: SessionExerciseItem[];
  sessionId?: string;
  sessionName?: string;
  occurrenceId?: string;
  scheduleId?: string;
  enrollmentId?: string;
  isAdHoc?: boolean;
  phase?: 'exercise' | 'rest' | 'completed';
  currentIndex: number;
  tracker?: SetTrackerState;
  timeLeft?: number;
  restTimeLeft?: number;
  totalElapsedTime: number;
  completedIndices: number[];
  savedAt: string;
  date: string;
}

export function saveActiveSessionState(state: Omit<ActiveWorkoutSessionState, 'savedAt' | 'date'> & { date?: string }): boolean {
  try {
    workspaceStorage.setItem(WORKOUT_SESSION_STORAGE_KEY, JSON.stringify({
      ...state, date: state.date || getLocalDateString(), savedAt: new Date().toISOString(),
    }));
    window.dispatchEvent(new Event(WORKOUT_SESSION_CHANGED));
    return true;
  } catch {
    return false;
  }
}

export function loadActiveSessionState(): ActiveWorkoutSessionState | null {
  try {
    const raw = workspaceStorage.getItem(WORKOUT_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const state = JSON.parse(raw) as ActiveWorkoutSessionState;
    if (!state || typeof state.routineId !== 'string' || !state.routineId ||
      !Number.isInteger(state.currentIndex) || state.currentIndex < 0 ||
      !Number.isFinite(state.totalElapsedTime) || state.totalElapsedTime < 0 ||
      !Array.isArray(state.completedIndices) ||
      !state.completedIndices.every(index => Number.isInteger(index) && index >= 0) ||
      !Number.isFinite(Date.parse(state.savedAt))) return null;
    if (state.exercises && (!Array.isArray(state.exercises) || state.exercises.length === 0 ||
      state.currentIndex >= state.exercises.length || state.exercises.some(ex => !ex || typeof ex.id !== 'string'))) return null;
    if (state.sessionItems && (!Array.isArray(state.sessionItems) ||
      state.sessionItems.some(item => !item || typeof item.itemId !== 'string' || typeof item.exerciseId !== 'string'))) return null;
    if (state.phase && !['exercise', 'rest', 'completed'].includes(state.phase)) return null;
    if ([state.timeLeft, state.restTimeLeft].some(value => value !== undefined && (!Number.isFinite(value) || value < 0))) return null;
    if (state.tracker && (!Number.isInteger(state.tracker.currentSet) || state.tracker.currentSet < 1 ||
      !['right', 'left', 'none'].includes(state.tracker.currentSide) ||
      !Number.isFinite(state.tracker.setTimeLeft) || state.tracker.setTimeLeft < 0 ||
      typeof state.tracker.setTimerRunning !== 'boolean' ||
      (state.tracker.readyCountdown !== null && (!Number.isInteger(state.tracker.readyCountdown) || state.tracker.readyCountdown < 0)) ||
      !Number.isFinite(state.tracker.setRestTimeLeft) || state.tracker.setRestTimeLeft < 0)) return null;
    return { ...state, completedIndices: [...new Set(state.completedIndices)] };
  } catch {
    return null;
  }
}

export function clearActiveSessionState(): void {
  workspaceStorage.removeItem(WORKOUT_SESSION_STORAGE_KEY);
  window.dispatchEvent(new Event(WORKOUT_SESSION_CHANGED));
}

export function matchesActiveSession(state: ActiveWorkoutSessionState | null, routineId: string, sessionId?: string, occurrenceId?: string): boolean {
  return Boolean(state && state.routineId === routineId && state.sessionId === sessionId && state.occurrenceId === occurrenceId);
}

export function hasActiveResumableSession(): boolean {
  return loadActiveSessionState() !== null;
}
