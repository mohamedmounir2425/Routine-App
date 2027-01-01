import { db } from '../../db/database';
import { calculatePlanProgress } from '../../db/goalPlanQueries';
import { addDaysToLocalDate, getLocalDateString } from '../../utils/dateUtils';
import { getDailyPrayersState, getQuranDailyStatus } from '../../db/worshipQueries';
import { getFocusHistory } from '../work/public';
import { getEnabledSpaceConfigs } from '../../config/spacesConfig';

const FARD_PRAYER_CODES = new Set(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']);

export async function loadTodayInsights(
  date = getLocalDateString(),
  options?: { includeGoals?: boolean }
) {
  const includeGoals = options?.includeGoals !== false;
  const [tasks, plans, milestones, workouts, azkar, dayPlan, settings, prayerLogs, quranLogs] = await Promise.all([
    db.tasks.toArray(),
    includeGoals ? db.plans.toArray() : Promise.resolve([]),
    includeGoals ? db.planMilestones.toArray() : Promise.resolve([]),
    db.workoutLogs.toArray(),
    db.azkarLogs.toArray(),
    db.dayPlans.get(date),
    db.settings.get('current_settings'),
    db.prayerDailyLogs.toArray(),
    db.quranLogs.toArray(),
  ]);
  const completedOn = (task: typeof tasks[number], day: string) =>
    task.isRecurring
      ? !!task.recurringCompletionDates?.includes(day)
      : !!task.isCompleted && !!task.completedAt && getLocalDateString(new Date(task.completedAt)) === day;
  const goals = includeGoals
    ? await Promise.all(
        plans
          .filter((plan) => plan.status === 'active' && !plan.isArchived)
          .map(async (plan) => {
            const linked = tasks.filter((task) => task.planId === plan.id && !task.isArchived);
            const stages = milestones.filter((milestone) => milestone.planId === plan.id).sort((a, b) => a.order - b.order);
            return {
              id: plan.id,
              title: plan.title,
              percent: await calculatePlanProgress(plan.id),
              completedMilestones: stages.filter((stage) => stage.isCompleted).length,
              totalMilestones: stages.length,
              completedTasks: linked.filter((task) => task.isCompleted && !task.isRecurring).length,
              totalTasks: linked.filter((task) => !task.isRecurring).length,
              todayCompleted: linked.filter((task) => completedOn(task, date)).length,
              nextMilestone: stages.find((stage) => !stage.isCompleted)?.title,
              nextTask: linked.find((task) => !task.isCompleted && task.status !== 'WAITING')?.title,
            };
          })
      )
    : [];
  const focusHistory = getFocusHistory();
  const week = Array.from({ length: 7 }, (_, index) => {
    const day = addDaysToLocalDate(date, index - 6);
    const taskCount = tasks.filter((task) => !task.isArchived && completedOn(task, day)).length;
    const legacyPrayers = getDailyPrayersState(day);
    const dexiePrayerSet = new Set(
      prayerLogs
        .filter((l) => l.logDate === day && l.status !== 'missed' && FARD_PRAYER_CODES.has(l.prayerCode))
        .map((l) => l.prayerCode)
    );
    const prayersDone = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].filter(
      (code) => dexiePrayerSet.has(code as typeof prayerLogs[number]['prayerCode']) || Boolean(legacyPrayers[code]?.fard)
    ).length;
    const dexieQuranPages = quranLogs
      .filter((l) => l.logDate === day)
      .reduce((sum, l) => sum + Number(l.pagesCount || 0), 0);
    const quranPages = Math.max(dexieQuranPages, getQuranDailyStatus(day).pagesRead || 0);
    const activityCount =
      workouts.filter((log) => getLocalDateString(new Date(log.completedAt)) === day).length +
      azkar.filter((log) => log.date === day && log.isFullyCompleted).length +
      prayersDone +
      (quranPages > 0 ? 1 : 0);
    return {
      date: day,
      count: taskCount + activityCount,
      focusMinutes: focusHistory
        .filter((session) => getLocalDateString(new Date(session.date)) === day)
        .reduce((sum, session) => sum + session.minutes, 0),
    };
  });
  return {
    tasks,
    dayPlan,
    goals,
    week,
    enabledSpaces: getEnabledSpaceConfigs(settings?.enabledSpaces).map((space) => space.id),
    todayAchievements: tasks.filter((task) => !task.isArchived && completedOn(task, date)),
  };
}

export type TodayInsights = Awaited<ReturnType<typeof loadTodayInsights>>;
