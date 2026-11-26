import { Routine, WeeklyScheduleItem, PlanSession } from '../types';
import { db, getUserSettings, updateUserSettings } from './database';
import { FOUR_WEEK_PLAN } from './seedData';
import { getLocalDateString, parseLocalDate } from '../utils/dateUtils';
import { getDayHealthScheduleStatus, FOUR_WEEK_TEMPLATE_PLAN_ID, saveWorkoutPlan, deleteWorkoutPlanWithOptions } from './healthPlanService';

export interface TodayPlanStatus {
  isWorkoutDay: boolean;
  isRestDay: boolean;
  restReason?: string;
  weekNumber: number;
  sessionCode?: 'A' | 'B' | 'C' | 'D';
  sessionTitle?: string;
  session?: PlanSession | null;
  routine: Routine | null;
  estimatedMinutes: number;
  scheduleItem: WeeklyScheduleItem;
  nextSession?: {
    dayNameAr: string;
    sessionCode: 'A' | 'B' | 'C' | 'D';
    title: string;
    time: string;
  };
  completedSessionsThisWeek: number;
  totalSessionsThisWeek: number;
  overallCompletedSessions: number;
  totalOverallSessions: number;
}

export async function getTodayPlanStatus(customDateStr?: string): Promise<TodayPlanStatus> {
  const settings = await getUserSettings();
  const currentWeekNum = settings.currentWeekNumber || 1;
  const dateStr = customDateStr || getLocalDateString();
  const parsedDate = parseLocalDate(dateStr);
  const todayDay = parsedDate.getDay();
  const dayNames = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

  const dayStatus = await getDayHealthScheduleStatus(dateStr);
  const primaryOcc = dayStatus.dueOccurrences[0] || dayStatus.completedOccurrences[0] || dayStatus.occurrences[0];

  const currentWeek = FOUR_WEEK_PLAN.find(w => w.weekNumber === currentWeekNum) || FOUR_WEEK_PLAN[0];
  let todaySession: PlanSession | null = null;
  let routine: Routine | null = null;

  if (primaryOcc) {
    routine = (await db.routines.get(primaryOcc.routineId)) || null;
    if (primaryOcc.sessionCode) {
      todaySession = currentWeek.sessions.find(s => s.sessionCode === primaryOcc.sessionCode) || null;
    } else {
      todaySession = currentWeek.sessions.find(s => s.routineId === primaryOcc.routineId) || null;
    }
  }

  const isWorkoutDay = dayStatus.occurrences.filter(o => o.status !== 'postponed').length > 0;
  const isRestDay = !isWorkoutDay;

  const scheduleItem: WeeklyScheduleItem = {
    dayOfWeek: todayDay,
    dayNameAr: dayNames[todayDay],
    routineId: routine?.id || null,
    isRestDay: dayStatus.isPlannedRestDay,
    restReason: dayStatus.isPlannedRestDay
      ? (dayStatus.restReason || 'يوم راحة مخطط')
      : 'لا توجد جلسات مجدولة اليوم',
    sessionCode: (primaryOcc?.sessionCode as WeeklyScheduleItem['sessionCode']) || todaySession?.sessionCode,
    weekNumber: primaryOcc?.weekNumber || currentWeekNum,
  };

  let nextSessionInfo: TodayPlanStatus['nextSession'] = undefined;
  if (isRestDay) {
    for (let i = 1; i <= 7; i++) {
      const nextDate = new Date(parsedDate.getFullYear(), parsedDate.getMonth(), parsedDate.getDate() + i);
      const nextDateStr = getLocalDateString(nextDate);
      const nextStatus = await getDayHealthScheduleStatus(nextDateStr);
      const nextOcc = nextStatus.dueOccurrences[0] || nextStatus.occurrences.find(o => o.status !== 'postponed');
      if (nextOcc) {
        nextSessionInfo = {
          dayNameAr: dayNames[nextDate.getDay()],
          sessionCode: (nextOcc.sessionCode || 'A') as 'A' | 'B' | 'C' | 'D',
          title: nextOcc.sessionName || nextOcc.routineName || 'جلسة التمرين التالية',
          time: `${nextOcc.durationMinutes || 15} دقيقة`,
        };
        break;
      }
    }
  }

  const weekRoutineIds = currentWeek.sessions.map(s => s.routineId);
  const allLogs = await db.workoutLogs.toArray();
  const completedRoutinesThisWeek = new Set(
    allLogs.filter(l => weekRoutineIds.includes(l.routineId)).map(l => l.routineId)
  );
  const uniqueSessionsCompleted = new Set(allLogs.map(l => l.routineId)).size;

  return {
    isWorkoutDay,
    isRestDay,
    restReason: scheduleItem.restReason,
    weekNumber: currentWeekNum,
    sessionCode: scheduleItem.sessionCode,
    sessionTitle: primaryOcc?.sessionName || todaySession?.title || routine?.name,
    session: todaySession,
    routine,
    estimatedMinutes: primaryOcc?.durationMinutes || routine?.totalEstimatedMinutes || 0,
    scheduleItem,
    nextSession: nextSessionInfo,
    completedSessionsThisWeek: completedRoutinesThisWeek.size,
    totalSessionsThisWeek: currentWeek.sessions.length,
    overallCompletedSessions: Math.min(16, uniqueSessionsCompleted),
    totalOverallSessions: 16,
  };
}

export async function setActivePlanWeek(weekNumber: number): Promise<void> {
  await updateUserSettings({ currentWeekNumber: weekNumber });
  const week = FOUR_WEEK_PLAN.find(w => w.weekNumber === weekNumber);
  if (!week) return;

  const templatePlan = await db.routines.get(FOUR_WEEK_TEMPLATE_PLAN_ID);
  if (templatePlan) {
    const nextEnrollment = {
      ...(templatePlan.enrollment || {
        enrollmentId: `enroll-${FOUR_WEEK_TEMPLATE_PLAN_ID}-${Date.now()}`,
        status: 'active' as const,
        startedAt: new Date().toISOString(),
        startDate: getLocalDateString(),
      }),
      currentWeekNumber: weekNumber,
    };
    await db.routines.put({
      ...templatePlan,
      isCustom: true,
      enrollment: nextEnrollment,
    });
  }

  // Update unified workoutSchedules for the 4-week sessions
  const existingSchedules = await db.workoutSchedules.toArray();
  const fourWeekRoutineIds = new Set(
    FOUR_WEEK_PLAN.flatMap(w => w.sessions.map(s => s.routineId))
  );
  for (const s of existingSchedules) {
    if (fourWeekRoutineIds.has(s.routineId) || s.id.startsWith('fourweek-ws-')) {
      await db.workoutSchedules.delete(s.id);
    }
  }

  for (const s of week.sessions) {
    await db.workoutSchedules.put({
      id: `fourweek-ws-day-${s.dayOfWeek}`,
      dayOfWeek: s.dayOfWeek,
      routineId: s.routineId,
      sessionId: s.id,
      sessionName: s.title,
      scheduledTime: '',
      sessionLabel: s.title,
      durationMinutes: s.estimatedMinutes,
      isEnabled: true,
      weekNumber,
      sessionCode: s.sessionCode,
    });
  }
}

export async function getTodayRoutine(): Promise<{ routine: Routine | null; isRestDay: boolean; scheduleItem: WeeklyScheduleItem }> {
  const planStatus = await getTodayPlanStatus();
  return {
    routine: planStatus.routine,
    isRestDay: planStatus.isRestDay,
    scheduleItem: planStatus.scheduleItem,
  };
}

export interface StreakStats {
  currentStreak: number;
  longestStreak: number;
  lastWorkoutDate: string | null;
  totalWorkouts: number;
  totalMinutes: number;
  hasWorkedOutToday: boolean;
}

export async function calculateStreakStats(): Promise<StreakStats> {
  const allLogs = await db.workoutLogs.orderBy('completedAt').reverse().toArray();
  
  if (allLogs.length === 0) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      lastWorkoutDate: null,
      totalWorkouts: 0,
      totalMinutes: 0,
      hasWorkedOutToday: false,
    };
  }

  const totalWorkouts = allLogs.length;
  const totalMinutes = allLogs.reduce((acc, log) => acc + (log.durationMinutes || 0), 0);
  const lastWorkout = allLogs[0];
  const lastWorkoutDate = lastWorkout ? lastWorkout.completedAt : null;

  const uniqueDates = Array.from(
    new Set(
      allLogs.map(l => {
        if (/^\d{4}-\d{2}-\d{2}$/.test(l.completedAt)) return l.completedAt;
        const d = new Date(l.completedAt);
        return Number.isNaN(d.getTime()) ? l.completedAt.slice(0, 10) : getLocalDateString(d);
      })
    )
  ).sort().reverse();

  const today = new Date();
  const todayStr = getLocalDateString(today);
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const yesterdayStr = getLocalDateString(yesterday);

  const hasWorkedOutToday = uniqueDates.includes(todayStr);

  let currentStreak = 0;
  let checkDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  if (!hasWorkedOutToday) {
    if (uniqueDates.includes(yesterdayStr)) {
      checkDate = yesterday;
    } else {
      return {
        currentStreak: 0,
        longestStreak: calculateLongestStreak(uniqueDates),
        lastWorkoutDate,
        totalWorkouts,
        totalMinutes,
        hasWorkedOutToday: false,
      };
    }
  }

  while (true) {
    const dStr = getLocalDateString(checkDate);
    if (uniqueDates.includes(dStr)) {
      currentStreak++;
      checkDate.setDate(checkDate.getDate() - 1);
    } else {
      break;
    }
  }

  return {
    currentStreak,
    longestStreak: Math.max(currentStreak, calculateLongestStreak(uniqueDates)),
    lastWorkoutDate,
    totalWorkouts,
    totalMinutes,
    hasWorkedOutToday,
  };
}

function calculateLongestStreak(sortedDescDates: string[]): number {
  if (sortedDescDates.length === 0) return 0;
  const sortedAsc = [...sortedDescDates].sort();
  let maxStreak = 1;
  let current = 1;

  for (let i = 1; i < sortedAsc.length; i++) {
    const prev = parseLocalDate(sortedAsc[i - 1]);
    const curr = parseLocalDate(sortedAsc[i]);
    const diffTime = curr.getTime() - prev.getTime();
    const diffDays = Math.round(diffTime / (1000 * 3600 * 24));

    if (diffDays === 1) {
      current++;
      maxStreak = Math.max(maxStreak, current);
    } else if (diffDays > 1) {
      current = 1;
    }
  }

  return maxStreak;
}

export async function saveCustomRoutine(routine: Routine): Promise<void> {
  const sessions = routine.sessions && routine.sessions.length > 0
    ? routine.sessions
    : [
        {
          id: `session-1`,
          name: routine.name,
          estimatedMinutes: routine.totalEstimatedMinutes,
          items: (routine.exerciseIds || []).map((id, idx) => ({
            itemId: `item-${idx}`,
            exerciseId: id,
            sets: 1,
            mode: 'duration' as const,
            durationSeconds: routine.customExerciseConfigs?.[id]?.durationSeconds || 45,
            restSeconds: routine.customExerciseConfigs?.[id]?.restAfterSeconds ?? 15,
          })),
        },
      ];

  await saveWorkoutPlan(
    {
      ...routine,
      sessions,
    },
    db
  );
}

export async function deleteCustomRoutine(routineId: string): Promise<void> {
  await deleteWorkoutPlanWithOptions(routineId, 'delete_keep_history', db);
}

export async function getWeeklyCompletionStatus(): Promise<{ [dayOfWeek: number]: boolean }> {
  const result: { [dayOfWeek: number]: boolean } = {
    0: false, 1: false, 2: false, 3: false, 4: false, 5: false, 6: false
  };

  const now = new Date();
  const currentDay = now.getDay();
  const daysFromSat = (currentDay + 1) % 7;
  
  const startOfWeek = new Date(now);
  startOfWeek.setDate(now.getDate() - daysFromSat);
  startOfWeek.setHours(0, 0, 0, 0);

  const endOfWeek = new Date(startOfWeek);
  endOfWeek.setDate(startOfWeek.getDate() + 6);
  endOfWeek.setHours(23, 59, 59, 999);

  const logs = await db.workoutLogs
    .where('completedAt')
    .between(startOfWeek.toISOString(), endOfWeek.toISOString(), true, true)
    .toArray();

  for (const log of logs) {
    const logDate = new Date(log.completedAt);
    const day = logDate.getDay();
    result[day] = true;
  }

  return result;
}
