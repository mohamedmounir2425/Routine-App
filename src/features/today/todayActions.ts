import { db } from '../../db/database';
import { LifeTask, HomeProject, WorkoutLog } from '../../types';
import { AzkarCategoryKey, AzkarLog, togglePrayerLog, recordQuranTilawah } from '../worship/public';
import { toggleTaskCompletion } from '../../db/taskQueries';
import { completeProjectStep } from '../../db/projectQueries';
import {
  saveAzkarLog,
  deleteAzkarLogsForCategory,
  getDailyPrayersState,
  updateDailyPrayerRecord,
  recordQuranPageRead,
  DailyPrayerRecord,
} from '../../db/worshipQueries';
import { syncSingleTask, syncSingleWorkoutLog } from '../../db/syncEngine';
import { getLocalDateString } from '../../utils/dateUtils';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';

/**
 * Executes a task completion from the Today Execution Center.
 * Preserves recurring definition by modifying recurringCompletionDates for today
 * instead of mutating the source recurrence rule or history of past days.
 */
export async function executeToggleTask(
  taskId: string,
  targetDateStr?: string
): Promise<LifeTask | null> {
  const today = targetDateStr || getLocalDateString();

  try {
    const task = await db.tasks.get(taskId);
    if (!task) return null;

    // 1. Recurring task handling
    if (task.isRecurring) {
      const dates = Array.isArray(task.recurringCompletionDates) ? task.recurringCompletionDates : [];
      const isAlreadyCompletedToday = dates.includes(today);

      let updatedDates: string[];
      if (isAlreadyCompletedToday) {
        updatedDates = dates.filter((d) => d !== today);
      } else {
        updatedDates = [...dates, today];
      }

      const updatedTask: LifeTask = {
        ...task,
        recurringCompletionDates: updatedDates,
        // Keep main isCompleted false so the recurring definition stays active for future days
        isCompleted: false,
      };

      await db.tasks.put(updatedTask);

      if (isSupabaseConfigured()) {
        supabase.auth.getSession().then(({ data: { session } }) => {
          if (session?.user) {
            syncSingleTask(session.user.id, updatedTask);
          }
        });
      }

      return updatedTask;
    }

    // 2. Non-recurring task handling
    return await toggleTaskCompletion(taskId);
  } catch (error) {
    console.error(`Failed to execute toggle for task ${taskId}:`, error);
    return null;
  }
}


/**
 * Toggles the Fard prayer completion state for today.
 * Updates legacy workspaceStorage synchronously first (so legacy callers stay consistent)
 * and awaits the Worship v2 Dexie prayerDailyLogs sync so /today, /worship, and /plans
 * never race on refresh.
 */
export async function executeTogglePrayer(
  prayerId: string,
  targetDateStr?: string,
  currentDoneOverride?: boolean
): Promise<DailyPrayerRecord> {
  const dateStr = targetDateStr || getLocalDateString();
  const state = getDailyPrayersState(dateStr);
  const current = state[prayerId] || { fard: false, jamaah: false, sunnah: false };
  const currentlyDone =
    typeof currentDoneOverride === 'boolean' ? currentDoneOverride : Boolean(current.fard);
  const nextFard = !currentlyDone;

  // Synchronous legacy cache update BEFORE any await
  const next = updateDailyPrayerRecord(
    prayerId,
    {
      fard: nextFard,
      jamaah: nextFard ? current.jamaah : false,
    },
    dateStr
  );

  if (
    prayerId === 'fajr' ||
    prayerId === 'dhuhr' ||
    prayerId === 'asr' ||
    prayerId === 'maghrib' ||
    prayerId === 'isha'
  ) {
    try {
      const logId = `prayer_${dateStr}_${prayerId}`;
      const existing = await db.prayerDailyLogs.get(logId);
      const existingDone = Boolean(existing && existing.status !== 'missed');
      if (existingDone !== nextFard) {
        await togglePrayerLog(prayerId, dateStr, 'on_time');
      }
    } catch (err) {
      console.warn('Could not sync prayer toggle to Worship v2 table:', err);
    }
  }
  return next;
}

/**
 * Completes the active step of a home project, advancing to the next step.
 */
export async function executeCompleteProjectAction(
  projectId: string,
  stepId: string
): Promise<HomeProject | null> {
  return await completeProjectStep(projectId, stepId);
}

/**
 * Records an incremental page read for today's Quran target.
 * Updates legacy workspaceStorage synchronously first and awaits Worship v2 Dexie quranLogs.
 */
export async function executeAddQuranPage(
  amount: number = 1,
  targetDateStr?: string
): Promise<number> {
  const dateStr = targetDateStr || getLocalDateString();
  // Synchronous legacy cache update BEFORE any await
  const status = recordQuranPageRead(amount, dateStr);
  if (amount > 0) {
    try {
      await recordQuranTilawah({ pagesCount: amount, logDate: dateStr });
    } catch (err) {
      console.warn('Could not sync Quran log to Worship v2 table:', err);
    }
  }
  return status.pagesRead;
}

/**
 * Explicit helper to log a completed workout from the Today Player launcher.
 */
export async function executeLogWorkout(
  log: WorkoutLog,
  userId?: string
): Promise<void> {
  try {
    await db.workoutLogs.put(log);
    if (userId && isSupabaseConfigured()) {
      syncSingleWorkoutLog(userId, log);
    }
  } catch (error) {
    console.error('Failed to log workout session:', error);
  }
}

/**
 * Marks an Azkar session (morning/evening) fully completed for today.
 */
export async function executeCompleteAzkar(
  categoryKey: AzkarCategoryKey,
  targetDateStr?: string
): Promise<void> {
  const date = targetDateStr || getLocalDateString();
  const categoryArabic = categoryKey === 'morning' ? 'أذكار الصباح' : categoryKey === 'evening' ? 'أذكار المساء' : 'أذكار اليوم';
  const log: AzkarLog = {
    id: `azkar_${categoryKey}_${date}`,
    categoryKey,
    categoryArabic,
    totalDhikr: 10,
    completedDhikr: 10,
    durationSeconds: 300,
    date,
    completedAt: new Date().toISOString(),
    isFullyCompleted: true,
  };
  await saveAzkarLog(log);
}

/**
 * Undoes an Azkar completion for a given category and date.
 */
export async function executeUndoAzkar(
  categoryKey: AzkarCategoryKey,
  targetDateStr?: string
): Promise<void> {
  const date = targetDateStr || getLocalDateString();
  await deleteAzkarLogsForCategory(categoryKey, date);
}

