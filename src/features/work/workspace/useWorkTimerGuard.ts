import { useCallback, useEffect, useRef, useState } from 'react';
import type { LifeTask } from '../../../types';
import {
  discardActiveFocus,
  evaluateTimerGuard,
  getFocusGuardSettings,
  getPersistedActiveFocusState,
  pauseActiveFocus,
  pauseActiveFocusWithDuration,
  saveFocusGuardSettings,
  trimIdleAndContinueFocus,
  updateActiveFocusLastActivity,
  type ActiveFocusState,
  type FocusGuardSettings,
  type TimerGuardEvaluation,
} from '../focus/focusEngine';
import type { WorkTimerGuardModalProps } from './WorkTimerGuardModal';

import { computeElapsedSeconds } from './WorkLiveElapsedTimer';

interface UseWorkTimerGuardParams {
  activeFocus: ActiveFocusState;
  focusedTask: LifeTask | null;
  onAfterMutate: () => Promise<void> | void;
}

const ACTIVITY_THROTTLE_MS = 30_000;
const RETURN_SNOOZE_MS = 10 * 60_000;

function formatTabTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function useWorkTimerGuard({
  activeFocus,
  focusedTask,
  onAfterMutate,
}: UseWorkTimerGuardParams) {
  const [settings, setSettings] = useState<FocusGuardSettings>(() =>
    getFocusGuardSettings()
  );
  const [promptOpen, setPromptOpen] = useState(false);
  const [promptMode, setPromptMode] = useState<'return' | 'stopping'>('return');
  const [evaluation, setEvaluation] = useState<TimerGuardEvaluation | null>(null);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const promptOpenRef = useRef(promptOpen);
  promptOpenRef.current = promptOpen;

  const focusedTaskRef = useRef(focusedTask);
  focusedTaskRef.current = focusedTask;

  const lastWriteMsRef = useRef(0);
  const snoozedUntilMsRef = useRef(0);
  const baseTitleRef = useRef<string | null>(null);

  // Sync snooze when session changes
  useEffect(() => {
    snoozedUntilMsRef.current = 0;
    lastWriteMsRef.current = 0;
    if (!activeFocus.focusedTaskId) {
      setPromptOpen(false);
      setEvaluation(null);
    }
  }, [activeFocus.focusedTaskId, activeFocus.activeSession?.id]);

  // Live Browser Tab Title indicator while a focus timer is running (zero React re-renders)
  const activeSessionStartedAt = activeFocus.activeSession?.startedAt ?? null;
  useEffect(() => {
    if (typeof document === 'undefined') return;

    if (!focusedTask || !activeSessionStartedAt) {
      if (baseTitleRef.current !== null) {
        document.title = baseTitleRef.current;
        baseTitleRef.current = null;
      }
      return;
    }

    if (baseTitleRef.current === null) {
      baseTitleRef.current = document.title.startsWith('⏱ ') ? 'Routine' : document.title;
    }

    const shortTitle =
      focusedTask.title.length > 36
        ? `${focusedTask.title.slice(0, 35)}…`
        : focusedTask.title;
    const updateTitle = () => {
      document.title = `⏱ ${formatTabTimer(computeElapsedSeconds(activeSessionStartedAt))} · ${shortTitle}`;
    };
    updateTitle();
    const id = window.setInterval(updateTitle, 1000);
    return () => window.clearInterval(id);
  }, [focusedTask, activeSessionStartedAt]);

  // Restore document.title on unmount
  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined' && baseTitleRef.current !== null) {
        document.title = baseTitleRef.current;
        baseTitleRef.current = null;
      }
    };
  }, []);

  // Client-side Activity & Return Detection (zero network calls)
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      !activeFocus.focusedTaskId ||
      !activeFocus.activeSession?.startedAt
    ) {
      return;
    }

    const checkGuard = (isReturnCheck: boolean) => {
      if (promptOpenRef.current || !settingsRef.current.enabled) return;
      const persisted = getPersistedActiveFocusState();
      if (!persisted.focusedTaskId || !persisted.activeSession) return;

      const evalResult = evaluateTimerGuard(
        persisted.activeSession,
        persisted.lastActivityAt,
        new Date(),
        settingsRef.current
      );

      if (evalResult) {
        if (focusedTaskRef.current && Date.now() >= snoozedUntilMsRef.current) {
          setEvaluation(evalResult);
          setPromptMode('return');
          setPromptOpen(true);
        }
        // Never overwrite pre-idle lastActivityAt while an unresolved gap is pending/snoozed
        return;
      }

      if (!isReturnCheck) {
        const nowMs = Date.now();
        if (nowMs - lastWriteMsRef.current >= ACTIVITY_THROTTLE_MS) {
          lastWriteMsRef.current = nowMs;
          updateActiveFocusLastActivity(new Date(nowMs));
        }
      }
    };

    // Immediate evaluation on mount / session switch (catches tabs reopened after hours)
    checkGuard(true);

    const onActivity = () => checkGuard(false);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkGuard(true);
      }
    };

    window.addEventListener('pointerdown', onActivity, { passive: true });
    window.addEventListener('keydown', onActivity, { passive: true });
    window.addEventListener('wheel', onActivity, { passive: true });
    window.addEventListener('touchstart', onActivity, { passive: true });
    window.addEventListener('focus', onVisibility, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);

    // Light 30s interval catches long-session threshold even during continuous work
    const intervalId = window.setInterval(() => checkGuard(true), ACTIVITY_THROTTLE_MS);

    return () => {
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('keydown', onActivity);
      window.removeEventListener('wheel', onActivity);
      window.removeEventListener('touchstart', onActivity);
      window.removeEventListener('focus', onVisibility);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(intervalId);
    };
  }, [activeFocus.focusedTaskId, activeFocus.activeSession?.id, activeFocus.activeSession?.startedAt]);

  const requestStopFocus = useCallback(async (): Promise<boolean> => {
    const persisted = getPersistedActiveFocusState();
    if (!persisted.focusedTaskId || !persisted.activeSession) {
      return false;
    }

    if (settingsRef.current.enabled && focusedTaskRef.current) {
      const evalResult = evaluateTimerGuard(
        persisted.activeSession,
        persisted.lastActivityAt,
        new Date(),
        settingsRef.current
      );
      if (evalResult) {
        setEvaluation(evalResult);
        setPromptMode('stopping');
        setPromptOpen(true);
        return false;
      }
    }

    await pauseActiveFocus();
    await onAfterMutate();
    return true;
  }, [onAfterMutate]);

  const handleDiscardIdleAndContinue = useCallback(async () => {
    const activeMins = evaluation?.activeBeforeIdleMinutes ?? 0;
    await trimIdleAndContinueFocus(activeMins);
    await onAfterMutate();
    snoozedUntilMsRef.current = 0;
    lastWriteMsRef.current = Date.now();
    setPromptOpen(false);
    setEvaluation(null);
  }, [evaluation, onAfterMutate]);

  const handleSaveActiveAndStop = useCallback(async () => {
    const activeMins = evaluation?.activeBeforeIdleMinutes ?? 0;
    await pauseActiveFocusWithDuration(activeMins > 0 ? activeMins : 0);
    await onAfterMutate();
    setPromptOpen(false);
    setEvaluation(null);
  }, [evaluation, onAfterMutate]);

  const handleKeepAllAndContinue = useCallback(() => {
    const now = new Date();
    lastWriteMsRef.current = now.getTime();
    snoozedUntilMsRef.current = now.getTime() + RETURN_SNOOZE_MS;
    updateActiveFocusLastActivity(now);
    setPromptOpen(false);
    setEvaluation(null);
  }, []);

  const handleSaveFullAndStop = useCallback(async () => {
    await pauseActiveFocusWithDuration(null);
    await onAfterMutate();
    setPromptOpen(false);
    setEvaluation(null);
  }, [onAfterMutate]);

  const handleSaveCustomAndStop = useCallback(
    async (minutes: number) => {
      await pauseActiveFocusWithDuration(minutes);
      await onAfterMutate();
      setPromptOpen(false);
      setEvaluation(null);
    },
    [onAfterMutate]
  );

  const handleDiscardSession = useCallback(() => {
    setPromptOpen(false);
    setEvaluation(null);
    discardActiveFocus();
    void onAfterMutate();
  }, [onAfterMutate]);

  const handleUpdateSettings = useCallback((next: FocusGuardSettings) => {
    const saved = saveFocusGuardSettings(next);
    setSettings(saved);
  }, []);

  const handleDismiss = useCallback(() => {
    snoozedUntilMsRef.current = Date.now() + RETURN_SNOOZE_MS;
    setPromptOpen(false);
  }, []);

  const guardModalProps: Omit<WorkTimerGuardModalProps, 'dir'> = {
    open: promptOpen,
    task: focusedTask,
    evaluation,
    mode: promptMode,
    settings,
    onDiscardIdleAndContinue: handleDiscardIdleAndContinue,
    onSaveActiveAndStop: handleSaveActiveAndStop,
    onKeepAllAndContinue: handleKeepAllAndContinue,
    onSaveFullAndStop: handleSaveFullAndStop,
    onSaveCustomAndStop: handleSaveCustomAndStop,
    onDiscardSession: handleDiscardSession,
    onUpdateSettings: handleUpdateSettings,
    onDismiss: handleDismiss,
  };

  return {
    requestStopFocus,
    guardModalProps,
  };
}
