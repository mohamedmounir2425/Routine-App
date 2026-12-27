import type { LearningItem } from '../types/learning';

export const LEARNING_PACING_STORAGE_KEY = 'worship_learning_pacing_v1';

export type LearningDurationPreset = '1w' | '2w' | '1m' | '2m' | 'open';

export interface LearningPacingPlan {
  itemId: string;
  preset: LearningDurationPreset;
  /** Null when preset === 'open' */
  durationDays: number | null;
  startDate: string; // YYYY-MM-DD
  /** Units already completed when this plan started/rebalanced */
  baselineUnits: number;
  latestTakeaway?: string;
}

export const DURATION_PRESET_OPTIONS: ReadonlyArray<{
  value: LearningDurationPreset;
  label: string;
  days: number | null;
}> = [
  { value: '1w', label: 'أسبوع', days: 7 },
  { value: '2w', label: 'أسبوعين', days: 14 },
  { value: '1m', label: 'شهر', days: 28 },
  { value: '2m', label: 'شهرين', days: 56 },
  { value: 'open', label: 'مفتوح (بدون مدة)', days: null },
];

export function getUnitLabelAr(unit: LearningItem['unitLabel']): string {
  switch (unit) {
    case 'lesson':
      return 'درس';
    case 'lecture':
      return 'محاضرة';
    case 'page':
      return 'صفحة';
    case 'chapter':
      return 'فصل';
  }
}

export interface LearningForecast {
  percent: number;
  remainingUnits: number;
  estimatedDays: number;
  daysSinceLastStudy: number | null;
  needsGentleNudge: boolean;
  forecastLabel: string;
}

export function computeLearningForecast(
  item: LearningItem,
  todayStr: string
): LearningForecast {
  const total = Math.max(1, item.totalUnits);
  const completed = Math.min(total, Math.max(0, item.completedUnits));
  const remainingUnits = Math.max(0, total - completed);
  const percent = Math.round((completed / total) * 100);
  const dailyPace = Math.max(0.25, item.targetDailyUnits || 1);
  const estimatedDays = remainingUnits === 0 ? 0 : Math.ceil(remainingUnits / dailyPace);

  let daysSinceLastStudy: number | null = null;
  if (item.lastStudiedAt) {
    const lastDate = new Date(item.lastStudiedAt);
    const todayDate = new Date(`${todayStr}T23:59:59`);
    if (Number.isFinite(lastDate.getTime())) {
      daysSinceLastStudy = Math.max(
        0,
        Math.floor((todayDate.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24))
      );
    }
  }

  const needsGentleNudge =
    item.status === 'active' && remainingUnits > 0 && daysSinceLastStudy !== null && daysSinceLastStudy >= 4;

  let forecastLabel: string;
  if (remainingUnits === 0) {
    forecastLabel = '🎉 أتممته بحمد الله!';
  } else if (needsGentleNudge) {
    forecastLabel = `آخر إنجاز منذ ${daysSinceLastStudy} أيام — لا تنقطع، سجل خطوة صغيرة اليوم!`;
  } else if (estimatedDays <= 1) {
    forecastLabel = 'أوشكت على الختم — يوم واحد متبقٍ بمعدلك الحالي!';
  } else {
    forecastLabel = `تختمه خلال ${estimatedDays} يوماً بمعدل ${item.targetDailyUnits} ${getUnitLabelAr(item.unitLabel)} يومياً`;
  }

  return {
    percent,
    remainingUnits,
    estimatedDays,
    daysSinceLastStudy,
    needsGentleNudge,
    forecastLabel,
  };
}

export function loadAllLearningPacingPlans(): Record<string, LearningPacingPlan> {
  try {
    const raw = localStorage.getItem(LEARNING_PACING_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, LearningPacingPlan>) : {};
  } catch {
    return {};
  }
}

export function getLearningPacingPlan(itemId: string): LearningPacingPlan | null {
  const all = loadAllLearningPacingPlans();
  return all[itemId] ?? null;
}

export function saveLearningPacingPlan(plan: LearningPacingPlan): void {
  const all = loadAllLearningPacingPlans();
  all[plan.itemId] = plan;
  try {
    localStorage.setItem(LEARNING_PACING_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore
  }
}

export function deleteLearningPacingPlan(itemId: string): void {
  const all = loadAllLearningPacingPlans();
  if (!(itemId in all)) return;
  delete all[itemId];
  try {
    localStorage.setItem(LEARNING_PACING_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore
  }
}

export interface WeeklyMilestoneCell {
  weekIndex: number; // 1..totalWeeks
  targetCumulativeUnits: number;
  quotaThisWeek: number;
  doneInThisWeek: number;
  state: 'done' | 'current' | 'upcoming';
}

export interface LearningWeeklyMilestoneSummary {
  hasDuration: boolean;
  totalWeeks: number;
  currentWeekIndex: number; // 1..totalWeeks
  daysIntoCurrentWeek: number; // 0..6
  daysLeftInCurrentWeek: number; // 1..7
  daysRemainingTotal: number;
  weeklyQuota: number;
  doneThisWeek: number;
  remainingThisWeek: number;
  isBehindSchedule: boolean;
  isEarlyMidWeekWarning: boolean;
  statusHeadline: string;
  pacePreviewLabel: string;
  milestones: WeeklyMilestoneCell[];
}

export function previewDurationPace(
  totalUnits: number,
  durationDays: number | null,
  unitLabel: LearningItem['unitLabel']
): { weeklyUnits: number; dailyUnits: number; summaryText: string } {
  const unitAr = getUnitLabelAr(unitLabel);
  const safeTotal = Math.max(1, totalUnits);
  if (!durationDays || durationDays <= 0) {
    const defaultDaily = unitLabel === 'page' ? 10 : 1;
    return {
      weeklyUnits: defaultDaily * 7,
      dailyUnits: defaultDaily,
      summaryText: `إيقاع مفتوح ومريح — بمعدل ${defaultDaily} ${unitAr} وقتما يتيسر لك`,
    };
  }
  const weeks = Math.max(1, Math.round(durationDays / 7));
  const weeklyUnits = Math.max(1, Math.ceil(safeTotal / weeks));
  const dailyUnits = Math.max(1, Math.ceil(safeTotal / durationDays));

  if (weeklyUnits < 7) {
    return {
      weeklyUnits,
      dailyUnits: 1,
      summaryText: `خطتك المريحة: ${weeklyUnits} ${unitAr} في الأسبوع (حوالي ${unitAr} كل ${Math.max(1, Math.floor(7 / weeklyUnits))} أيام)`,
    };
  }

  return {
    weeklyUnits,
    dailyUnits,
    summaryText: `خطتك المريحة: ${weeklyUnits} ${unitAr} في الأسبوع (حوالي ${dailyUnits} ${unitAr} يومياً)`,
  };
}

/**
 * Splits a Course or Book goal into clear weekly milestones and detects early mid-week drift
 * BEFORE the whole deadline slips away.
 */
export function computeLearningWeeklyMilestones(
  item: LearningItem,
  plan: LearningPacingPlan | null,
  todayStr: string
): LearningWeeklyMilestoneSummary {
  const unitAr = getUnitLabelAr(item.unitLabel);

  if (!plan || !plan.durationDays || plan.preset === 'open') {
    const fallbackWeekly = Math.max(1, (item.targetDailyUnits || 1) * 5);
    return {
      hasDuration: false,
      totalWeeks: 0,
      currentWeekIndex: 1,
      daysIntoCurrentWeek: 0,
      daysLeftInCurrentWeek: 7,
      daysRemainingTotal: 0,
      weeklyQuota: fallbackWeekly,
      doneThisWeek: 0,
      remainingThisWeek: Math.max(0, item.totalUnits - item.completedUnits),
      isBehindSchedule: false,
      isEarlyMidWeekWarning: false,
      statusHeadline: `باقي ${Math.max(0, item.totalUnits - item.completedUnits)} ${unitAr} لإتمامه`,
      pacePreviewLabel: 'إيقاع مفتوح بدون مهلة محددة',
      milestones: [],
    };
  }

  const baseline = Math.min(item.totalUnits, Math.max(0, plan.baselineUnits || 0));
  const plannedUnits = Math.max(1, item.totalUnits - baseline);
  const progressSincePlan = Math.max(0, item.completedUnits - baseline);

  const totalWeeks = Math.max(1, Math.ceil(plan.durationDays / 7));
  const startMs = Date.parse(`${plan.startDate}T00:00:00`);
  const todayMs = Date.parse(`${todayStr}T00:00:00`);
  const elapsedDays =
    Number.isFinite(startMs) && Number.isFinite(todayMs)
      ? Math.max(0, Math.floor((todayMs - startMs) / 86_400_000))
      : 0;

  const rawWeekIndex = Math.floor(elapsedDays / 7) + 1;
  const currentWeekIndex = Math.min(totalWeeks, Math.max(1, rawWeekIndex));
  const isPastDeadline = elapsedDays >= plan.durationDays && item.completedUnits < item.totalUnits;
  const daysIntoCurrentWeek = elapsedDays < plan.durationDays ? elapsedDays % 7 : 6;
  const daysLeftInCurrentWeek = Math.max(1, 7 - daysIntoCurrentWeek);
  const daysRemainingTotal = Math.max(0, plan.durationDays - elapsedDays);

  const milestones: WeeklyMilestoneCell[] = [];
  let prevTarget = 0;

  for (let w = 1; w <= totalWeeks; w++) {
    const targetCumulative =
      w === totalWeeks ? plannedUnits : Math.min(plannedUnits, Math.round((plannedUnits * w) / totalWeeks));
    const quotaThisWeek = Math.max(1, targetCumulative - prevTarget);
    const doneInThisWeek = Math.max(0, Math.min(quotaThisWeek, progressSincePlan - prevTarget));

    const state: WeeklyMilestoneCell['state'] =
      progressSincePlan >= targetCumulative
        ? 'done'
        : w <= currentWeekIndex
          ? 'current'
          : 'upcoming';

    milestones.push({
      weekIndex: w,
      targetCumulativeUnits: baseline + targetCumulative,
      quotaThisWeek,
      doneInThisWeek,
      state,
    });
    prevTarget = targetCumulative;
  }

  const calendarCell = milestones[currentWeekIndex - 1] ?? milestones[0];
  const prevWeekTargetSincePlan =
    currentWeekIndex > 1 ? milestones[currentWeekIndex - 2].targetCumulativeUnits - baseline : 0;

  const behindFromPreviousWeeks = progressSincePlan < prevWeekTargetSincePlan;
  const isBehindSchedule = isPastDeadline || behindFromPreviousWeeks;

  const currentTargetSincePlan = calendarCell.targetCumulativeUnits - baseline;
  const remainingToCurrentWeekGoal = Math.max(0, currentTargetSincePlan - progressSincePlan);
  const doneTowardsCurrentWeek = Math.max(0, calendarCell.quotaThisWeek - remainingToCurrentWeekGoal);

  const expectedByTodayInWeek = (calendarCell.quotaThisWeek * (daysIntoCurrentWeek + 1)) / 7;
  const isEarlyMidWeekWarning =
    !isBehindSchedule &&
    item.completedUnits < item.totalUnits &&
    daysIntoCurrentWeek >= 3 &&
    doneTowardsCurrentWeek + 0.5 < expectedByTodayInWeek &&
    remainingToCurrentWeekGoal > 0;

  let statusHeadline: string;
  if (item.completedUnits >= item.totalUnits) {
    statusHeadline = 'أتممت الهدف بالكامل بحمد الله!';
  } else if (isPastDeadline) {
    statusHeadline = `انتهت المدة المحددة وبقي ${item.totalUnits - item.completedUnits} ${unitAr} — أعد توازن الخطة بضغطة`;
  } else if (behindFromPreviousWeeks) {
    statusHeadline = `متأخر بـ ${remainingToCurrentWeekGoal} ${unitAr} للوصول لمحطة الأسبوع ${currentWeekIndex}`;
  } else if (remainingToCurrentWeekGoal === 0) {
    statusHeadline = `أنجزت هدف الأسبوع ${currentWeekIndex} بالكامل! ما تزيده يريحك الأسبوع القادم`;
  } else if (isEarlyMidWeekWarning) {
    statusHeadline = `تنبيه مبكر: بقي ${daysLeftInCurrentWeek} أيام في الأسبوع وباقي ${remainingToCurrentWeekGoal} ${unitAr} من هدف الأسبوع`;
  } else {
    statusHeadline = `هدف الأسبوع ${currentWeekIndex}: بقي ${remainingToCurrentWeekGoal} من ${calendarCell.quotaThisWeek} ${unitAr}`;
  }

  return {
    hasDuration: true,
    totalWeeks,
    currentWeekIndex,
    daysIntoCurrentWeek,
    daysLeftInCurrentWeek,
    daysRemainingTotal,
    weeklyQuota: calendarCell.quotaThisWeek,
    doneThisWeek: doneTowardsCurrentWeek,
    remainingThisWeek: remainingToCurrentWeekGoal,
    isBehindSchedule,
    isEarlyMidWeekWarning,
    statusHeadline,
    pacePreviewLabel: `${calendarCell.quotaThisWeek} ${unitAr} أسبوعياً · باقي ${daysRemainingTotal} يوم`,
    milestones,
  };
}

export function rebalanceLearningPacingPlan(
  item: LearningItem,
  plan: LearningPacingPlan,
  mode: 'distribute' | 'extend_week',
  todayStr: string
): LearningPacingPlan {
  const startMs = Date.parse(`${plan.startDate}T00:00:00`);
  const todayMs = Date.parse(`${todayStr}T00:00:00`);
  const elapsed =
    Number.isFinite(startMs) && Number.isFinite(todayMs)
      ? Math.max(0, Math.floor((todayMs - startMs) / 86_400_000))
      : 0;
  const remainingDays = Math.max(7, (plan.durationDays ?? 14) - elapsed);
  const nextDurationDays = mode === 'extend_week' ? remainingDays + 7 : remainingDays;

  const updated: LearningPacingPlan = {
    ...plan,
    startDate: todayStr,
    baselineUnits: item.completedUnits,
    durationDays: nextDurationDays,
  };
  saveLearningPacingPlan(updated);
  return updated;
}
