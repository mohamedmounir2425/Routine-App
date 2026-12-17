import type {
  AzkarCategoryKey,
  AzkarLog,
  LearningItem,
  LearningLog,
  PrayerCode,
  PrayerDailyLog,
  QuranHifzTracker,
  QuranLog,
  QuranQualityRating,
  WirdLog,
  WirdTarget,
  WirdTimeSlot,
  WorshipSeason,
  WorshipSettings,
} from '../types';
import type { PrayerTimesResult } from '../prayers/prayerTimesEngine';

export interface WorshipThreeRingsResult {
  wirdAndPrayerPct: number; // 0..100
  quranPct: number; // 0..100
  learningAndCharityPct: number; // 0..100
  overallPct: number; // 0..100
  prayersDone: number;
  wirdsDone: number;
  wirdsTotal: number;
  quranPagesToday: number;
  quranTargetToday: number;
  hasRevisionOrHifzToday: boolean;
  charityDoneToday: boolean;
  learningLoggedToday: boolean;
  protectedByMinTarget: boolean;
}

export const FARD_PRAYER_CODES = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;

export const SUNNAH_12_SLOTS = [
  { code: 'sunnah_fajr' as const, label: 'قبل الفجر', rakaat: 2 },
  { code: 'sunnah_dhuhr' as const, label: 'قبل الظهر', rakaat: 4 },
  { code: 'sunnah_dhuhr_after' as const, label: 'بعد الظهر', rakaat: 2 },
  { code: 'sunnah_maghrib' as const, label: 'بعد المغرب', rakaat: 2 },
  { code: 'sunnah_isha' as const, label: 'بعد العشاء', rakaat: 2 },
] as const;

export function calcSunnah12Progress(
  prayerLogs: PrayerDailyLog[],
  dateStr: string
): { completedRakaat: number; totalRakaat: 12; completedCodes: Set<string>; isComplete: boolean } {
  const completedCodes = new Set<string>();
  for (const p of prayerLogs) {
    if (p.logDate === dateStr && p.status !== 'missed') {
      completedCodes.add(p.prayerCode);
    }
  }
  const completedRakaat = SUNNAH_12_SLOTS.reduce(
    (sum, s) => sum + (completedCodes.has(s.code) ? s.rakaat : 0),
    0
  );
  return {
    completedRakaat,
    totalRakaat: 12,
    completedCodes,
    isComplete: completedRakaat >= 12,
  };
}

export function getWirdTimeSlotMeta(slot: WirdTimeSlot): { label: string; order: number; icon: string } {
  switch (slot) {
    case 'fajr_morning':
      return { label: 'الصباح والفجر', order: 1, icon: '🌅' };
    case 'daytime':
      return { label: 'النهار', order: 2, icon: '☀️' };
    case 'before_maghrib':
      return { label: 'قبل المغرب والمساء', order: 3, icon: '🌇' };
    case 'evening_night':
      return { label: 'الليل والقيام', order: 4, icon: '🌙' };
    case 'anytime':
    default:
      return { label: 'في أي وقت', order: 5, icon: '✨' };
  }
}

export function getActiveWirdsForSeason(
  allTargets: WirdTarget[],
  activeSeason: WorshipSeason | null
): WirdTarget[] {
  return allTargets
    .filter((w) => {
      if (!w.isActive) return false;
      if (!w.seasonId) return true;
      return activeSeason ? w.seasonId === activeSeason.id : false;
    })
    .sort((a, b) => {
      const slotDiff = getWirdTimeSlotMeta(a.timeSlot).order - getWirdTimeSlotMeta(b.timeSlot).order;
      if (slotDiff !== 0) return slotDiff;
      return a.sortOrder - b.sortOrder;
    });
}

export function calcWorshipThreeRings(params: {
  todayStr: string;
  settings: WorshipSettings;
  activeSeason: WorshipSeason | null;
  prayerLogs: PrayerDailyLog[];
  azkarLogs: AzkarLog[];
  wirdTargets: WirdTarget[];
  wirdLogs: WirdLog[];
  quranLogs: QuranLog[];
  learningLogs: LearningLog[];
}): WorshipThreeRingsResult {
  const {
    todayStr,
    settings,
    activeSeason,
    prayerLogs,
    azkarLogs,
    wirdTargets,
    wirdLogs,
    quranLogs,
    learningLogs,
  } = params;

  const todayPrayers = prayerLogs.filter((p) => p.logDate === todayStr && p.status !== 'missed');
  const prayersDone = FARD_PRAYER_CODES.filter((code) =>
    todayPrayers.some((p) => p.prayerCode === code)
  ).length;

  const visibleWirds = getActiveWirdsForSeason(wirdTargets, activeSeason);
  const todayWirdLogs = wirdLogs.filter((l) => l.logDate === todayStr);
  const todayAzkar = azkarLogs.filter((a) => a.date === todayStr && a.isFullyCompleted);

  let wirdsDone = 0;
  let protectedByMinTarget = false;
  let charityDoneToday = false;

  for (const target of visibleWirds) {
    let completed = 0;
    if (target.kind === 'azkar_pack') {
      const hasAzkar = todayAzkar.some((a) => a.categoryKey === target.codeOrKey);
      const hasWirdLog = todayWirdLogs.some((l) => l.wirdId === target.id && l.completedCount >= 1);
      completed = hasAzkar || hasWirdLog ? 1 : 0;
    } else {
      completed = todayWirdLogs
        .filter((l) => l.wirdId === target.id)
        .reduce((sum, l) => sum + l.completedCount, 0);
    }

    if (completed >= target.targetCount) {
      wirdsDone++;
    } else if (completed >= target.minTarget && target.minTarget < target.targetCount) {
      wirdsDone++;
      protectedByMinTarget = true;
    }

    if ((target.kind === 'charity' || target.kind === 'good_deed') && completed >= 1) {
      charityDoneToday = true;
    }
  }

  // Ring 1: Prayers (60%) + Wirds (40%)
  const prayerPct = (prayersDone / 5) * 60;
  const wirdPct = visibleWirds.length > 0 ? (wirdsDone / visibleWirds.length) * 40 : 40;
  const wirdAndPrayerPct = Math.min(100, Math.round(prayerPct + wirdPct));

  // Ring 2: Quran (Tilawah pages + Hifz/Revision bonus)
  const todayQuranLogs = quranLogs.filter((q) => q.logDate === todayStr);
  const quranPagesToday = todayQuranLogs.reduce((sum, q) => sum + (q.pagesCount || 0), 0);
  const hasRevisionOrHifzToday = todayQuranLogs.some(
    (q) => q.activityType === 'hifz' || q.activityType === 'revision'
  );
  const quranTargetToday = Math.max(1, settings.quranDailyGoalPages || 4);
  const tilawahRatio = Math.min(1, quranPagesToday / quranTargetToday);
  const quranPct = Math.min(
    100,
    Math.round(hasRevisionOrHifzToday ? Math.max(tilawahRatio * 100, 75) : tilawahRatio * 100)
  );

  // Ring 3: Learning & Charity (50% learning + 50% charity/good deed)
  const learningLoggedToday = learningLogs.some((l) => l.logDate === todayStr);
  const anyCharityLog =
    charityDoneToday ||
    todayWirdLogs.some((l) => l.charityAmount !== null && l.charityAmount !== undefined && l.charityAmount > 0);
  const learningAndCharityPct =
    (learningLoggedToday ? 50 : 0) + (anyCharityLog ? 50 : 0);

  const overallPct = Math.round((wirdAndPrayerPct + quranPct + learningAndCharityPct) / 3);

  return {
    wirdAndPrayerPct,
    quranPct,
    learningAndCharityPct,
    overallPct,
    prayersDone,
    wirdsDone,
    wirdsTotal: visibleWirds.length,
    quranPagesToday,
    quranTargetToday,
    hasRevisionOrHifzToday,
    charityDoneToday: anyCharityLog,
    learningLoggedToday,
    protectedByMinTarget,
  };
}

/**
 * Spaced Repetition next-review calculation for QuranHifzTracker.
 * - needs_review -> 1 day, strength max(1, current - 1)
 * - good -> 5 days, strength min(5, current + 1)
 * - solid -> 14 days, strength 5
 */
export function computeSpacedRepetitionNext(
  tracker: QuranHifzTracker,
  rating: QuranQualityRating,
  todayStr: string
): { strengthLevel: number; intervalDays: number; nextReviewDate: string } {
  let intervalDays = 5;
  let strengthLevel = tracker.strengthLevel;

  if (rating === 'needs_review') {
    intervalDays = 1;
    strengthLevel = Math.max(1, tracker.strengthLevel - 1);
  } else if (rating === 'good') {
    intervalDays = 5;
    strengthLevel = Math.min(5, Math.max(3, tracker.strengthLevel + 1));
  } else {
    intervalDays = 14;
    strengthLevel = 5;
  }

  const base = new Date(`${todayStr}T00:00:00`);
  base.setDate(base.getDate() + intervalDays);
  const nextReviewDate = `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(base.getDate()).padStart(2, '0')}`;

  return { strengthLevel, intervalDays, nextReviewDate };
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

export interface SeasonalKhatmaPace {
  seasonName: string;
  totalTargetPages: number;
  pagesReadInSeason: number;
  remainingPages: number;
  remainingDays: number;
  pagesPerDayNeeded: number;
  percentComplete: number;
}

export function computeSeasonalKhatmaPace(
  season: WorshipSeason,
  quranLogs: QuranLog[],
  todayStr: string
): SeasonalKhatmaPace {
  const totalTargetPages = Math.max(1, season.khatmaTargetCount) * 604;
  const pagesReadInSeason = quranLogs
    .filter(
      (q) =>
        q.activityType === 'tilawah' &&
        (q.seasonId === season.id || (q.logDate >= season.startDate && q.logDate <= season.endDate))
    )
    .reduce((sum, q) => sum + (q.pagesCount || 0), 0);

  const remainingPages = Math.max(0, totalTargetPages - pagesReadInSeason);
  const startMs = new Date(`${todayStr}T00:00:00`).getTime();
  const endMs = new Date(`${season.endDate}T00:00:00`).getTime();
  const remainingDays = Math.max(1, Math.ceil((endMs - startMs) / (1000 * 60 * 60 * 24)) + 1);
  const pagesPerDayNeeded = remainingPages === 0 ? 0 : Math.ceil(remainingPages / remainingDays);
  const percentComplete = Math.min(100, Math.round((pagesReadInSeason / totalTargetPages) * 100));

  return {
    seasonName: season.name,
    totalTargetPages,
    pagesReadInSeason,
    remainingPages,
    remainingDays,
    pagesPerDayNeeded,
    percentComplete,
  };
}

/**
 * Protected Streak: counts consecutive days (up to today or yesterday) where
 * the user logged at least 3 fard prayers OR completed any wird / quran / azkar.
 */
export function calcProtectedWorshipStreak(params: {
  todayStr: string;
  prayerLogs: PrayerDailyLog[];
  azkarLogs: AzkarLog[];
  wirdLogs: WirdLog[];
  quranLogs: QuranLog[];
}): number {
  const activeDates = new Set<string>();

  const fardCountByDate = new Map<string, number>();
  for (const p of params.prayerLogs) {
    if (p.status !== 'missed' && (FARD_PRAYER_CODES as readonly string[]).includes(p.prayerCode)) {
      fardCountByDate.set(p.logDate, (fardCountByDate.get(p.logDate) ?? 0) + 1);
    }
  }
  for (const [date, count] of fardCountByDate) {
    if (count >= 1) activeDates.add(date);
  }
  for (const a of params.azkarLogs) {
    if (a.isFullyCompleted) activeDates.add(a.date);
  }
  for (const w of params.wirdLogs) {
    if (w.completedCount > 0) activeDates.add(w.logDate);
  }
  for (const q of params.quranLogs) {
    if (q.pagesCount > 0 || q.activityType === 'hifz' || q.activityType === 'revision') {
      activeDates.add(q.logDate);
    }
  }

  if (activeDates.size === 0) return 0;

  const base = new Date(`${params.todayStr}T00:00:00`);
  const format = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const cursor = new Date(base);
  if (!activeDates.has(format(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!activeDates.has(format(cursor))) return 0;
  }

  let streak = 0;
  while (activeDates.has(format(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

// ============================================================
// TIME-AWARE WORSHIP SLOT & "NOW HERO" ENGINE
// ============================================================

const CHRONO_SLOTS: WirdTimeSlot[] = [
  'fajr_morning',
  'daytime',
  'before_maghrib',
  'evening_night',
];

export type SlotTemporalState = 'now' | 'upcoming' | 'anytime' | 'past';

/**
 * Maps current wall-clock time + today's prayer times to the active WirdTimeSlot.
 * - Fajr .. Dhuhr    -> fajr_morning
 * - Dhuhr .. Asr     -> daytime
 * - Asr .. Isha      -> before_maghrib (Evening Adhkar window)
 * - Isha .. Fajr     -> evening_night
 */
export function getCurrentWorshipTimeSlot(
  prayerTimes: PrayerTimesResult,
  now: Date = new Date()
): WirdTimeSlot {
  const t = now.getTime();
  if (t >= prayerTimes.fajr.getTime() && t < prayerTimes.dhuhr.getTime()) {
    return 'fajr_morning';
  }
  if (t >= prayerTimes.dhuhr.getTime() && t < prayerTimes.asr.getTime()) {
    return 'daytime';
  }
  if (t >= prayerTimes.asr.getTime() && t < prayerTimes.isha.getTime()) {
    return 'before_maghrib';
  }
  return 'evening_night';
}

export function getSlotTemporalState(
  slot: WirdTimeSlot,
  currentSlot: WirdTimeSlot
): SlotTemporalState {
  if (slot === currentSlot) return 'now';
  if (slot === 'anytime') return 'anytime';
  const curIdx = CHRONO_SLOTS.indexOf(currentSlot);
  const slotIdx = CHRONO_SLOTS.indexOf(slot);
  if (slotIdx > curIdx) return 'upcoming';
  return 'past';
}

/**
 * Dynamic priority for sorting time slots relative to the current time:
 * 0 = Current slot ("الآن")
 * 1..3 = Upcoming slots today
 * 4 = Anytime
 * 5..7 = Earlier slots today
 */
export function getTimeSlotDisplayPriority(
  slot: WirdTimeSlot,
  currentSlot: WirdTimeSlot
): number {
  if (slot === currentSlot) return 0;
  if (slot === 'anytime') return 4;
  const curIdx = CHRONO_SLOTS.indexOf(currentSlot);
  const slotIdx = CHRONO_SLOTS.indexOf(slot);
  if (slotIdx > curIdx) return slotIdx - curIdx;
  return 5 + slotIdx;
}

export type WorshipHeroAction =
  | { type: 'azkar'; categoryKey: AzkarCategoryKey }
  | { type: 'tasbeeh'; wirdId: string }
  | { type: 'tasbeeh_hub' }
  | { type: 'quran' }
  | { type: 'prayer'; code: PrayerCode }
  | { type: 'wird'; wird: WirdTarget };

export interface WorshipNowHeroRecommendation {
  badge: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  action: WorshipHeroAction;
  isAllWindowDone: boolean;
  currentSlot: WirdTimeSlot;
}

export function computeWorshipNowHero(params: {
  currentSlot: WirdTimeSlot;
  visibleWirds: WirdTarget[];
  isWirdDone: (target: WirdTarget) => boolean;
  azkarLogs: AzkarLog[];
  todayStr: string;
  completedPrayerCodes: Set<string>;
  quranPagesToday: number;
  quranTargetToday: number;
}): WorshipNowHeroRecommendation {
  const {
    currentSlot,
    visibleWirds,
    isWirdDone,
    azkarLogs,
    todayStr,
    completedPrayerCodes,
    quranPagesToday,
    quranTargetToday,
  } = params;

  const isAzkarDone = (key: AzkarCategoryKey) =>
    azkarLogs.some((a) => a.date === todayStr && a.categoryKey === key && a.isFullyCompleted);

  const slotPendingWirds = visibleWirds.filter(
    (w) => w.timeSlot === currentSlot && !isWirdDone(w)
  );

  const buildWirdHero = (w: WirdTarget, badge: string): WorshipNowHeroRecommendation => {
    if (w.kind === 'azkar_pack') {
      const cat = (w.codeOrKey as AzkarCategoryKey) || 'morning';
      return {
        badge,
        title: w.title,
        subtitle:
          cat === 'morning'
            ? 'تحصين وبداية مباركة ليومك — افتح الجلسة بضغطة واحدة'
            : cat === 'evening'
              ? 'حفظ وسكينة وطمأنينة لمسائك — افتح الجلسة بضغطة واحدة'
              : 'اقرأ وردك بوضع التركيز والهدوء',
        ctaLabel: 'ابدأ الآن',
        action: { type: 'azkar', categoryKey: cat },
        isAllWindowDone: false,
        currentSlot,
      };
    }
    if (w.kind === 'tasbeeh') {
      return {
        badge,
        title: w.title,
        subtitle: `الهدف اليومي ${w.targetCount} مرة — ابدأ مباشرة في السبحة`,
        ctaLabel: 'سبّح الآن',
        action: { type: 'tasbeeh', wirdId: w.id },
        isAllWindowDone: false,
        currentSlot,
      };
    }
    return {
      badge,
      title: w.title,
      subtitle: w.kind === 'charity' ? 'صدقة أو عمل خير يبارك يومك' : 'ورد مجدول لهذه الفترة',
      ctaLabel: w.kind === 'charity' ? 'سجّل الصدقة' : 'تم الآن',
      action: { type: 'wird', wird: w },
      isAllWindowDone: false,
      currentSlot,
    };
  };

  if (currentSlot === 'fajr_morning') {
    const morningAzkarWird = slotPendingWirds.find(
      (w) => w.kind === 'azkar_pack' && w.codeOrKey === 'morning'
    );
    if (morningAzkarWird) {
      return buildWirdHero(morningAzkarWird, 'وقته الآن · الصباح والفجر');
    }
    if (!isAzkarDone('morning') && !visibleWirds.some((w) => w.codeOrKey === 'morning')) {
      return {
        badge: 'وقته الآن · الصباح والفجر',
        title: 'أذكار الصباح',
        subtitle: 'تحصين وبداية مباركة ليومك — افتح الجلسة بضغطة واحدة',
        ctaLabel: 'ابدأ الآن',
        action: { type: 'azkar', categoryKey: 'morning' },
        isAllWindowDone: false,
        currentSlot,
      };
    }
    if (slotPendingWirds.length > 0) {
      return buildWirdHero(slotPendingWirds[0], 'وقته الآن · الصباح والفجر');
    }
    if (!completedPrayerCodes.has('sunnah_fajr')) {
      return {
        badge: 'وقته الآن · الصباح والفجر',
        title: 'سنة الفجر (ركعتان)',
        subtitle: 'ركعتا الفجر خير من الدنيا وما فيها',
        ctaLabel: 'سجّلها الآن',
        action: { type: 'prayer', code: 'sunnah_fajr' },
        isAllWindowDone: false,
        currentSlot,
      };
    }
    return {
      badge: 'أتممت أوراد الصباح',
      title: 'أتممت أوراد الصباح بحمد الله',
      subtitle: 'القادم: سنة الظهر وأوراد النهار',
      ctaLabel: 'افتح السبحة',
      action: { type: 'tasbeeh_hub' },
      isAllWindowDone: true,
      currentSlot,
    };
  }

  if (currentSlot === 'daytime') {
    if (slotPendingWirds.length > 0) {
      return buildWirdHero(slotPendingWirds[0], 'وقته الآن · النهار');
    }
    if (quranPagesToday < quranTargetToday) {
      const remaining = Math.max(1, quranTargetToday - quranPagesToday);
      return {
        badge: 'وقته الآن · النهار',
        title: 'ورد القرآن اليومي',
        subtitle: `متبقي ${remaining} ${remaining === 1 ? 'صفحة' : 'صفحات'} لإتمام هدف اليوم`,
        ctaLabel: 'افتح القرآن',
        action: { type: 'quran' },
        isAllWindowDone: false,
        currentSlot,
      };
    }
    return {
      badge: 'أتممت أوراد النهار',
      title: 'أتممت أوراد النهار بحمد الله',
      subtitle: 'القادم: أذكار المساء بعد العصر',
      ctaLabel: 'أذكار المساء',
      action: { type: 'azkar', categoryKey: 'evening' },
      isAllWindowDone: true,
      currentSlot,
    };
  }

  if (currentSlot === 'before_maghrib') {
    const eveningAzkarWird = slotPendingWirds.find(
      (w) => w.kind === 'azkar_pack' && w.codeOrKey === 'evening'
    );
    if (eveningAzkarWird) {
      return buildWirdHero(eveningAzkarWird, 'وقته الآن · المساء');
    }
    if (!isAzkarDone('evening') && !visibleWirds.some((w) => w.codeOrKey === 'evening')) {
      return {
        badge: 'وقته الآن · المساء',
        title: 'أذكار المساء',
        subtitle: 'حفظ وسكينة وطمأنينة لمسائك — افتح الجلسة بضغطة واحدة',
        ctaLabel: 'ابدأ الآن',
        action: { type: 'azkar', categoryKey: 'evening' },
        isAllWindowDone: false,
        currentSlot,
      };
    }
    if (slotPendingWirds.length > 0) {
      return buildWirdHero(slotPendingWirds[0], 'وقته الآن · قبل المغرب');
    }
    if (quranPagesToday < quranTargetToday) {
      const remaining = Math.max(1, quranTargetToday - quranPagesToday);
      return {
        badge: 'وقته الآن · المساء',
        title: 'ورد القرآن اليومي',
        subtitle: `متبقي ${remaining} ${remaining === 1 ? 'صفحة' : 'صفحات'} لإتمام هدف اليوم`,
        ctaLabel: 'افتح القرآن',
        action: { type: 'quran' },
        isAllWindowDone: false,
        currentSlot,
      };
    }
    return {
      badge: 'أتممت أوراد المساء',
      title: 'أتممت أوراد المساء بحمد الله',
      subtitle: 'القادم: أذكار النوم والوتر بعد العشاء',
      ctaLabel: 'أذكار النوم',
      action: { type: 'azkar', categoryKey: 'sleeping' },
      isAllWindowDone: true,
      currentSlot,
    };
  }

  // evening_night (after Isha / before Fajr)
  if (slotPendingWirds.length > 0) {
    return buildWirdHero(slotPendingWirds[0], 'وقته الآن · الليل والقيام');
  }
  if (!isAzkarDone('sleeping')) {
    return {
      badge: 'وقته الآن · الليل',
      title: 'أذكار النوم',
      subtitle: 'ختام هادئ ليومك وحفظ في منامك — افتح الجلسة بضغطة واحدة',
      ctaLabel: 'ابدأ الآن',
      action: { type: 'azkar', categoryKey: 'sleeping' },
      isAllWindowDone: false,
      currentSlot,
    };
  }
  if (!completedPrayerCodes.has('witr')) {
    return {
      badge: 'وقته الآن · الليل',
      title: 'صلاة الوتر',
      subtitle: 'اجعل آخر صلاتك بالليل وتراً',
      ctaLabel: 'سجّل الوتر',
      action: { type: 'prayer', code: 'witr' },
      isAllWindowDone: false,
      currentSlot,
    };
  }
  return {
    badge: 'ختام مبارك لليوم',
    title: 'أتممت أوراد يومك بحمد الله',
    subtitle: 'تقبّل الله طاعتك — القادم: أذكار الصباح بعد الفجر',
    ctaLabel: 'افتح السبحة',
    action: { type: 'tasbeeh_hub' },
    isAllWindowDone: true,
    currentSlot,
  };
}

export interface QuickAzkarShortcutInfo {
  categoryKey: 'morning' | 'evening' | 'sleeping';
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  badgeAr: string;
  badgeEn: string;
  isDone: boolean;
}

/**
 * Selects the single most relevant 1-tap Adhkar shortcut for the external Today page (/today).
 */
export function getQuickAzkarShortcutForNow(params: {
  prayerTimes: PrayerTimesResult;
  now?: Date;
  isMorningDone: boolean;
  isEveningDone: boolean;
  isSleepingDone: boolean;
}): QuickAzkarShortcutInfo {
  const { prayerTimes, now = new Date(), isMorningDone, isEveningDone, isSleepingDone } = params;
  const slot = getCurrentWorshipTimeSlot(prayerTimes, now);

  if (slot === 'fajr_morning' || (slot === 'daytime' && !isMorningDone)) {
    return {
      categoryKey: 'morning',
      titleAr: 'أذكار الصباح',
      titleEn: 'Morning Adhkar',
      subtitleAr: isMorningDone ? 'أتممت أذكار الصباح اليوم بحمد الله' : 'وقتها الآن — ابدأ الجلسة بضغطة واحدة',
      subtitleEn: isMorningDone ? 'Completed for today' : 'Due now — start session in 1 tap',
      badgeAr: isMorningDone ? 'مُنجز' : 'وقته الآن',
      badgeEn: isMorningDone ? 'Done' : 'Now',
      isDone: isMorningDone,
    };
  }

  if (slot === 'before_maghrib' || slot === 'daytime') {
    return {
      categoryKey: 'evening',
      titleAr: 'أذكار المساء',
      titleEn: 'Evening Adhkar',
      subtitleAr: isEveningDone ? 'أتممت أذكار المساء اليوم بحمد الله' : 'وقتها الآن — ابدأ الجلسة بضغطة واحدة',
      subtitleEn: isEveningDone ? 'Completed for today' : 'Due now — start session in 1 tap',
      badgeAr: isEveningDone ? 'مُنجز' : slot === 'before_maghrib' ? 'وقته الآن' : 'القادم',
      badgeEn: isEveningDone ? 'Done' : slot === 'before_maghrib' ? 'Now' : 'Up next',
      isDone: isEveningDone,
    };
  }

  // evening_night
  if (!isEveningDone && now.getHours() >= 18 && now.getHours() < 22) {
    return {
      categoryKey: 'evening',
      titleAr: 'أذكار المساء',
      titleEn: 'Evening Adhkar',
      subtitleAr: 'لم تُنجز بعد — افتح الجلسة مباشرة بضغطة واحدة',
      subtitleEn: 'Still pending — open session in 1 tap',
      badgeAr: 'وقته الآن',
      badgeEn: 'Now',
      isDone: false,
    };
  }

  return {
    categoryKey: 'sleeping',
    titleAr: 'أذكار النوم',
    titleEn: 'Sleep Adhkar',
    subtitleAr: isSleepingDone ? 'أتممت أذكار النوم الليلة بحمد الله' : 'ختام هادئ ليومك — ابدأ بضغطة واحدة',
    subtitleEn: isSleepingDone ? 'Completed for tonight' : 'Calm end to your day — start in 1 tap',
    badgeAr: isSleepingDone ? 'مُنجز' : 'وقته الآن',
    badgeEn: isSleepingDone ? 'Done' : 'Now',
    isDone: isSleepingDone,
  };
}
