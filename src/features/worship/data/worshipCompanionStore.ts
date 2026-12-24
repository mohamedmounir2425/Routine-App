import type {
  LearningItem,
  QuranHifzTracker,
  QuranLog,
  WorshipSettings,
} from '../types';
import { getSurahByNumber, getSurahForPage } from './surahMeta';
import { QURAN_JUZ_LIST, getJuzForPage, getRubsForJuz } from './quranJuzMeta';
import { getUnitLabelAr } from './worshipCalc';

// ============================================================
// 1. FLEXIBLE WEEKLY HALAQAH (SHEIKH SESSION) ENGINE & STORE
// ============================================================

export const HALAQAH_STORAGE_KEY = 'worship_halaqah_plan_v1';

/** JS Date.getDay(): 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat */
export const ARABIC_WEEKDAYS: ReadonlyArray<{ day: number; label: string; short: string }> = [
  { day: 6, label: 'السبت', short: 'سبت' },
  { day: 0, label: 'الأحد', short: 'أحد' },
  { day: 1, label: 'الاثنين', short: 'اثنين' },
  { day: 2, label: 'الثلاثاء', short: 'ثلاثاء' },
  { day: 3, label: 'الأربعاء', short: 'أربعاء' },
  { day: 4, label: 'الخميس', short: 'خميس' },
  { day: 5, label: 'الجمعة', short: 'جمعة' },
];

export interface HalaqahNewHifzTask {
  surahNumber: number;
  fromAyah: number;
  toAyah: number;
  fromPage: number;
  toPage: number;
  targetReps: number; // e.g., 5 self-recitations during the week
  completedReps: number;
  lastRepDate: string | null;
  isReady: boolean;
}

export type HalaqahRevisionScope = 'surah' | 'juz' | 'rub' | 'custom';

export interface HalaqahRevisionTask {
  scope: HalaqahRevisionScope;
  label: string;
  surahNumber?: number;
  juzNumber?: number;
  rubIndex?: number;
  fromPage?: number;
  toPage?: number;
  targetReps: number;
  completedReps: number;
  lastRevDate: string | null;
  isDone: boolean;
}

export interface HalaqahTajweedTask {
  title: string;
  notes: string;
  isDone: boolean;
}

export interface WorshipHalaqahPlan {
  /** Selected weekdays (0..6). Default: [4] (Thursday) */
  sessionDays: number[];
  newHifz: HalaqahNewHifzTask | null;
  revision: HalaqahRevisionTask | null;
  tajweed: HalaqahTajweedTask | null;
  showInToday: boolean;
  updatedAt: string;
}

export function createDefaultHalaqahPlan(): WorshipHalaqahPlan {
  return {
    sessionDays: [4], // Thursday by default
    newHifz: null,
    revision: null,
    tajweed: null,
    showInToday: true,
    updatedAt: new Date().toISOString(),
  };
}

export function loadHalaqahPlan(): WorshipHalaqahPlan {
  try {
    const raw = localStorage.getItem(HALAQAH_STORAGE_KEY);
    if (!raw) return createDefaultHalaqahPlan();
    const parsed = JSON.parse(raw) as Partial<WorshipHalaqahPlan>;
    const days = Array.isArray(parsed.sessionDays)
      ? parsed.sessionDays.filter((d): d is number => typeof d === 'number' && d >= 0 && d <= 6)
      : [4];
    return {
      sessionDays: days.length > 0 ? Array.from(new Set(days)) : [4],
      newHifz: parsed.newHifz ?? null,
      revision: parsed.revision ?? null,
      tajweed: parsed.tajweed ?? null,
      showInToday: parsed.showInToday !== false,
      updatedAt: parsed.updatedAt ?? new Date().toISOString(),
    };
  } catch {
    return createDefaultHalaqahPlan();
  }
}

export function saveHalaqahPlan(plan: WorshipHalaqahPlan): WorshipHalaqahPlan {
  const normalized: WorshipHalaqahPlan = {
    ...plan,
    sessionDays: plan.sessionDays.length > 0 ? Array.from(new Set(plan.sessionDays)) : [4],
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(HALAQAH_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // ignore storage errors
  }
  return normalized;
}

export interface NextHalaqahSessionInfo {
  nextDayOfWeek: number;
  nextDayLabel: string;
  daysUntil: number; // 0 = today!
  countdownLabel: string;
  scheduleSummaryLabel: string;
  isUrgent: boolean; // <= 2 days left
}

/**
 * Computes the closest upcoming Halaqah session from `todayStr` across 1, 2, or more weekly session days.
 */
export function computeNextHalaqahSession(
  sessionDays: number[],
  todayStr: string
): NextHalaqahSessionInfo {
  const validDays = sessionDays.length > 0 ? sessionDays : [4];
  const todayDate = new Date(`${todayStr}T12:00:00`);
  const todayDow = Number.isNaN(todayDate.getTime()) ? new Date().getDay() : todayDate.getDay();

  let bestDiff = 8;
  let bestDay = validDays[0];

  for (const d of validDays) {
    const diff = (d - todayDow + 7) % 7;
    if (diff < bestDiff) {
      bestDiff = diff;
      bestDay = d;
    }
  }

  const dayMeta = ARABIC_WEEKDAYS.find((w) => w.day === bestDay) ?? ARABIC_WEEKDAYS[5];
  const orderedLabels = ARABIC_WEEKDAYS.filter((w) => validDays.includes(w.day)).map((w) => w.label);
  const scheduleSummaryLabel =
    orderedLabels.length === 1
      ? `كل ${orderedLabels[0]}`
      : orderedLabels.length === 2
        ? `${orderedLabels[0]} و${orderedLabels[1]}`
        : orderedLabels.join(' · ');

  let countdownLabel: string;
  if (bestDiff === 0) {
    countdownLabel = `اليوم (${dayMeta.label}) موعد الحلقة!`;
  } else if (bestDiff === 1) {
    countdownLabel = `غداً ${dayMeta.label}`;
  } else if (bestDiff === 2) {
    countdownLabel = `بعد يومين (${dayMeta.label})`;
  } else {
    countdownLabel = `${dayMeta.label} القادم (باقي ${bestDiff} أيام)`;
  }

  return {
    nextDayOfWeek: bestDay,
    nextDayLabel: dayMeta.label,
    daysUntil: bestDiff,
    countdownLabel,
    scheduleSummaryLabel,
    isUrgent: bestDiff <= 2,
  };
}

export function formatNewHifzLabel(task: HalaqahNewHifzTask): string {
  const surah = getSurahByNumber(task.surahNumber);
  const ayahPart =
    task.fromAyah === task.toAyah
      ? `آية ${task.fromAyah}`
      : `الآيات ${task.fromAyah}–${task.toAyah}`;
  const pagePart =
    task.fromPage === task.toPage
      ? `ص ${task.fromPage}`
      : `ص ${task.fromPage}–${task.toPage}`;
  return `سورة ${surah.name} (${ayahPart} · ${pagePart})`;
}

export function buildRevisionLabel(input: {
  scope: HalaqahRevisionScope;
  surahNumber?: number;
  juzNumber?: number;
  rubIndex?: number;
  customText?: string;
}): { label: string; fromPage?: number; toPage?: number } {
  if (input.scope === 'surah') {
    const s = getSurahByNumber(input.surahNumber ?? 18);
    return {
      label: `سورة ${s.name}`,
      fromPage: s.startPage,
      toPage: s.endPage,
    };
  }
  if (input.scope === 'juz') {
    const j = QURAN_JUZ_LIST.find((x) => x.number === (input.juzNumber ?? 30)) ?? QURAN_JUZ_LIST[29];
    return {
      label: `الجزء ${j.number} (${j.name})`,
      fromPage: j.startPage,
      toPage: j.endPage,
    };
  }
  if (input.scope === 'rub') {
    const j = QURAN_JUZ_LIST.find((x) => x.number === (input.juzNumber ?? 30)) ?? QURAN_JUZ_LIST[29];
    const rubs = getRubsForJuz(j);
    const rub = rubs.find((r) => r.index === (input.rubIndex ?? 1)) ?? rubs[0];
    return {
      label: `الجزء ${j.number} · الربع ${rub.index} (ص ${rub.fromPage}–${rub.toPage})`,
      fromPage: rub.fromPage,
      toPage: rub.toPage,
    };
  }
  return {
    label: input.customText?.trim() || 'مراجعة حرة من المحفوظ',
  };
}

// ============================================================
// 2. STALE / NEGLECTED SURAHS RADAR (SORTED BY OLDEST REVIEW)
// ============================================================

export interface StaleMemorizedSegment {
  tracker: QuranHifzTracker;
  surahName: string;
  juzNumber: number;
  daysSinceReview: number;
  rangeLabel: string;
  statusTone: 'stale' | 'due' | 'fresh';
}

export function computeStaleMemorizedSegments(
  trackers: QuranHifzTracker[],
  todayStr: string
): StaleMemorizedSegment[] {
  const todayMs = Date.parse(`${todayStr}T23:59:59`);

  return trackers
    .map((tracker) => {
      const surah = getSurahByNumber(tracker.surahNumber);
      const refIso = tracker.lastReviewedAt || `${tracker.memorizedAt}T00:00:00`;
      const refMs = Date.parse(refIso);
      const daysSinceReview =
        Number.isFinite(refMs) && Number.isFinite(todayMs)
          ? Math.max(0, Math.floor((todayMs - refMs) / 86_400_000))
          : 0;

      const isFullSurah = tracker.fromAyah <= 1 && tracker.toAyah >= surah.ayahs;
      const rangeLabel = isFullSurah
        ? `سورة ${surah.name} كاملة`
        : `سورة ${surah.name} (${tracker.fromAyah}–${tracker.toAyah})`;

      const isDue = tracker.nextReviewDate <= todayStr;
      const statusTone: 'stale' | 'due' | 'fresh' =
        daysSinceReview >= 7 ? 'stale' : isDue ? 'due' : 'fresh';

      return {
        tracker,
        surahName: surah.name,
        juzNumber: getJuzForPage(tracker.fromPage).number,
        daysSinceReview,
        rangeLabel,
        statusTone,
      };
    })
    .sort((a, b) => {
      if (b.daysSinceReview !== a.daysSinceReview) {
        return b.daysSinceReview - a.daysSinceReview;
      }
      return a.tracker.nextReviewDate.localeCompare(b.tracker.nextReviewDate);
    });
}

// ============================================================
// 3. LEARNING DURATION & WEEKLY MILESTONES AUTO-PACING ENGINE
// ============================================================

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

  // Find the active milestone (either current calendar week, or earlier unfinished week if behind)
  const calendarCell = milestones[currentWeekIndex - 1] ?? milestones[0];
  const prevWeekTargetSincePlan =
    currentWeekIndex > 1 ? milestones[currentWeekIndex - 2].targetCumulativeUnits - baseline : 0;

  const behindFromPreviousWeeks = progressSincePlan < prevWeekTargetSincePlan;
  const isBehindSchedule = isPastDeadline || behindFromPreviousWeeks;

  const currentTargetSincePlan = calendarCell.targetCumulativeUnits - baseline;
  const remainingToCurrentWeekGoal = Math.max(0, currentTargetSincePlan - progressSincePlan);
  const doneTowardsCurrentWeek = Math.max(0, calendarCell.quotaThisWeek - remainingToCurrentWeekGoal);

  // Early mid-week warning: >= 3 days into the week and less than 40% of this week's quota done!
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

/**
 * Rebalances a delayed LearningPacingPlan in 1 tap:
 * - 'distribute': keeps remaining days (min 7 days) and resets baseline from today
 * - 'extend_week': adds +7 days from today's remaining window so weekly pace stays gentle
 */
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

// ============================================================
// 4. UNIFIED SMART NUDGES ENGINE (+ LIVE PREVIEW DEMO MODE!)
// ============================================================

export type WorshipSmartNudgeCategory = 'halaqah' | 'quran_tilawah' | 'learning' | 'stale_surah';

export interface WorshipSmartNudge {
  id: string;
  category: WorshipSmartNudgeCategory;
  badge: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  urgency: 'high' | 'medium';
  isDemo?: boolean;
  /** Optional target payload for quick action */
  learningItemId?: string;
  trackerId?: string;
}

export function computeWorshipSmartNudges(params: {
  todayStr: string;
  settings: WorshipSettings;
  halaqahPlan: WorshipHalaqahPlan;
  hifzTrackers: QuranHifzTracker[];
  quranLogs: QuranLog[];
  learningItems: LearningItem[];
  pacingPlans: Record<string, LearningPacingPlan>;
  demoPreview?: boolean;
}): WorshipSmartNudge[] {
  const {
    todayStr,
    settings,
    halaqahPlan,
    hifzTrackers,
    quranLogs,
    learningItems,
    pacingPlans,
    demoPreview = false,
  } = params;

  if (demoPreview) {
    const currentSurah = getSurahForPage(settings.quranCurrentPage || 142);
    return [
      {
        id: 'demo_halaqah_urgent',
        category: 'halaqah',
        badge: 'معاينة تنبيه الحلقة · باقي يومين',
        title: 'اقتربت حلقة الشيخ ولم يكتمل تثبيت الحفظ الجديد',
        subtitle: halaqahPlan.newHifz
          ? `بقي لك تثبيت ${formatNewHifzLabel(halaqahPlan.newHifz)} قبل موعد التسميع القادم.`
          : 'مرت 3 أيام بدون تسميع الحفظ الجديد (سورة آل عمران ١–٢٠) — ثبّته اليوم قبل الحلقة!',
        ctaLabel: 'افتح واجب الحلقة',
        urgency: 'high',
        isDemo: true,
      },
      {
        id: 'demo_learning_milestone',
        category: 'learning',
        badge: 'معاينة إنذار مبكر · هدف الأسبوع',
        title:
          learningItems[0]?.title
            ? `تأخر مبكر في «${learningItems[0].title}»`
            : 'تأخر مبكر في «دورة فقه العبادات الميسر»',
        subtitle:
          'بقي يومان على نهاية الأسبوع وما زال أمامك محاضرتان لإنجاز محطة هذا الأسبوع قبل أن تتراكم.',
        ctaLabel: 'أنجز درساً الآن',
        urgency: 'medium',
        isDemo: true,
        learningItemId: learningItems[0]?.id,
      },
      {
        id: 'demo_tilawah_gap',
        category: 'quran_tilawah',
        badge: 'معاينة ورد التلاوة · منذ 4 أيام',
        title: `فاصل المصحف ينتظرك عند صفحة ${settings.quranCurrentPage || 142} (سورة ${currentSurah.name})`,
        subtitle: 'مرّت 4 أيام دون تسجيل تلاوة — حتى وجه واحد اليوم يحيي وردك ويحرك الفاصل.',
        ctaLabel: 'سجّل تلاوة صفحة',
        urgency: 'medium',
        isDemo: true,
      },
      {
        id: 'demo_stale_surah',
        category: 'stale_surah',
        badge: 'معاينة رادار المحفوظ · منذ 18 يوماً',
        title: 'سورة الملك وسورة الكهف لم تُراجعا منذ أكثر من أسبوعين',
        subtitle: 'مراجعة سريعة لمدة 5 دقائق تحمي محفوظك القديم من التفلت.',
        ctaLabel: 'راجع المحفوظ',
        urgency: 'medium',
        isDemo: true,
      },
    ];
  }

  const nudges: WorshipSmartNudge[] = [];
  const todayMs = Date.parse(`${todayStr}T23:59:59`);

  // 1. Halaqah urgency or 3+ days Hifz inactivity
  const sessionInfo = computeNextHalaqahSession(halaqahPlan.sessionDays, todayStr);
  const hasPendingNewHifz = Boolean(halaqahPlan.newHifz && !halaqahPlan.newHifz.isReady);
  const hasPendingRevision = Boolean(halaqahPlan.revision && !halaqahPlan.revision.isDone);

  const hifzOrRevLogs = quranLogs
    .filter((q) => q.activityType === 'hifz' || q.activityType === 'revision')
    .sort((a, b) => b.logDate.localeCompare(a.logDate));

  const lastHifzDate =
    halaqahPlan.newHifz?.lastRepDate ||
    halaqahPlan.revision?.lastRevDate ||
    hifzOrRevLogs[0]?.logDate ||
    null;

  const daysSinceHifz =
    lastHifzDate && Number.isFinite(Date.parse(`${lastHifzDate}T00:00:00`))
      ? Math.max(0, Math.floor((todayMs - Date.parse(`${lastHifzDate}T00:00:00`)) / 86_400_000))
      : null;

  if ((hasPendingNewHifz || hasPendingRevision) && sessionInfo.daysUntil <= 2) {
    nudges.push({
      id: 'nudge_halaqah_upcoming',
      category: 'halaqah',
      badge: `حلقة الشيخ · ${sessionInfo.countdownLabel}`,
      title: hasPendingNewHifz
        ? `ثبّت الحفظ الجديد قبل حلقة ${sessionInfo.nextDayLabel}`
        : `أتمم واجب المراجعة قبل حلقة ${sessionInfo.nextDayLabel}`,
      subtitle: hasPendingNewHifz && halaqahPlan.newHifz
        ? `${formatNewHifzLabel(halaqahPlan.newHifz)} (${halaqahPlan.newHifz.completedReps}/${halaqahPlan.newHifz.targetReps} تسميع)`
        : halaqahPlan.revision?.label ?? 'راجع واجب الحلقة لتكون مستعداً للتسميع',
      ctaLabel: 'افتح واجب الحلقة',
      urgency: 'high',
    });
  } else if (
    (hasPendingNewHifz || hifzTrackers.length > 0) &&
    daysSinceHifz !== null &&
    daysSinceHifz >= 3
  ) {
    nudges.push({
      id: 'nudge_hifz_gap',
      category: 'halaqah',
      badge: `تنبيه الحفظ · منذ ${daysSinceHifz} أيام`,
      title: `مرّت ${daysSinceHifz} أيام منذ آخر حفظ أو مراجعة`,
      subtitle: hasPendingNewHifz && halaqahPlan.newHifz
        ? `ابدأ بتكرار ${formatNewHifzLabel(halaqahPlan.newHifz)} اليوم حتى لا يتراكم قبل ${sessionInfo.nextDayLabel}.`
        : 'خصّص 10 دقائق اليوم لتثبيت محفوظك واستعادة الإيقاع.',
      ctaLabel: 'راجع الآن',
      urgency: 'high',
    });
  }

  // 2. Learning Courses & Books: Early weekly milestone warning OR 3+ days untouched
  for (const item of learningItems) {
    if (item.status !== 'active' || item.completedUnits >= item.totalUnits) continue;
    const plan = pacingPlans[item.id] ?? null;
    const ms = computeLearningWeeklyMilestones(item, plan, todayStr);
    const unitAr = getUnitLabelAr(item.unitLabel);

    const lastStudyMs = item.lastStudiedAt ? Date.parse(item.lastStudiedAt) : Date.parse(item.createdAt);
    const daysIdle = Number.isFinite(lastStudyMs)
      ? Math.max(0, Math.floor((todayMs - lastStudyMs) / 86_400_000))
      : 0;

    if (ms.isBehindSchedule || ms.isEarlyMidWeekWarning) {
      nudges.push({
        id: `nudge_learn_pace_${item.id}`,
        category: 'learning',
        badge: ms.isBehindSchedule ? 'تأخر عن محطة الأسبوع' : 'إنذار مبكر · هدف الأسبوع',
        title: `${item.itemType === 'course' ? 'دورة' : 'كتاب'} «${item.title}»`,
        subtitle: ms.statusHeadline,
        ctaLabel: item.itemType === 'book' ? `سجّل قراءة صفحات` : `أنجز ${unitAr} #${item.completedUnits + 1}`,
        urgency: ms.isBehindSchedule ? 'high' : 'medium',
        learningItemId: item.id,
      });
    } else if (daysIdle >= 3) {
      nudges.push({
        id: `nudge_learn_idle_${item.id}`,
        category: 'learning',
        badge: `متوقف منذ ${daysIdle} أيام`,
        title: `نكمّل «${item.title}»؟`,
        subtitle: `واقف عند ${unitAr} ${item.completedUnits} من ${item.totalUnits} — خطوة واحدة اليوم تعيدك للمسار.`,
        ctaLabel: item.itemType === 'book' ? 'سجّل قراءة' : `أنجز ${unitAr} #${item.completedUnits + 1}`,
        urgency: 'medium',
        learningItemId: item.id,
      });
    }
  }

  // 3. Quran Tilawah inactivity (3+ days without reading)
  const tilawahLogs = quranLogs
    .filter((q) => q.activityType === 'tilawah')
    .sort((a, b) => b.logDate.localeCompare(a.logDate));

  if (tilawahLogs.length > 0) {
    const lastTilawahMs = Date.parse(`${tilawahLogs[0].logDate}T00:00:00`);
    const daysSinceTilawah = Number.isFinite(lastTilawahMs)
      ? Math.max(0, Math.floor((todayMs - lastTilawahMs) / 86_400_000))
      : 0;
    if (daysSinceTilawah >= 3) {
      const surah = getSurahForPage(settings.quranCurrentPage || 1);
      nudges.push({
        id: 'nudge_tilawah_idle',
        category: 'quran_tilawah',
        badge: `ورد التلاوة · منذ ${daysSinceTilawah} أيام`,
        title: `فاصل المصحف عند ص ${settings.quranCurrentPage} (سورة ${surah.name})`,
        subtitle: `مرّت ${daysSinceTilawah} أيام دون تسجيل تلاوة — اقرأ ولو صفحة واحدة اليوم.`,
        ctaLabel: 'سجّل تلاوة صفحة',
        urgency: 'medium',
      });
    }
  }

  // 4. Stale memorized Surahs (14+ days unreviewed)
  const staleList = computeStaleMemorizedSegments(hifzTrackers, todayStr).filter(
    (s) => s.daysSinceReview >= 14
  );
  if (staleList.length > 0) {
    const oldest = staleList[0];
    nudges.push({
      id: `nudge_stale_surah_${oldest.tracker.id}`,
      category: 'stale_surah',
      badge: `رادار المراجعة · منذ ${oldest.daysSinceReview} يوم`,
      title: `${oldest.rangeLabel} لم تُراجع منذ فترة`,
      subtitle:
        staleList.length > 1
          ? `وهناك ${staleList.length - 1} مقاطع أخرى تنتظر المراجعة حتى لا تتفلت.`
          : 'راجعها اليوم وثبّت حفظك بضغطة واحدة.',
      ctaLabel: 'راجع المحفوظ',
      urgency: 'medium',
      trackerId: oldest.tracker.id,
    });
  }

  return nudges;
}
