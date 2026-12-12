export type AzkarCategoryKey =
  | 'morning'
  | 'evening'
  | 'waking'
  | 'sleeping'
  | 'after_prayer'
  | 'ruqyah'
  | 'misc'
  | 'all';

export interface Dhikr {
  id: string;
  categoryKey: AzkarCategoryKey;
  categoryArabic: string;
  text: string;
  paragraphs: string[];
  count: number;
  description?: string;
  reference?: string;
}

export interface AzkarLog {
  id: string;
  date: string; // YYYY-MM-DD
  categoryKey: AzkarCategoryKey;
  categoryArabic: string;
  totalDhikr: number;
  completedDhikr: number;
  isFullyCompleted: boolean;
  durationSeconds: number;
  completedAt: string; // ISO String
}

// ==========================================
// V2 GROUP 5: WORSHIP DOMAIN TYPES (ERD)
// ==========================================

export type WorshipCalculationMethod = 'Egyptian' | 'UmmAlQura' | 'Dubai';

export interface WorshipSettings {
  id: string; // 'current_worship_settings'
  prayerCity: string;
  prayerLatitude: number;
  prayerLongitude: number;
  calculationMethod: WorshipCalculationMethod;
  quranDailyGoalPages: number;
  quranCurrentSurah: number; // 1..114
  quranCurrentAyah: number;
  quranCurrentPage: number; // 1..604
  tasbeehFullscreenTap: boolean;
  tasbeehVibrateEvery: number;
  hideCharityAmounts: boolean;
  streakFreezeCount: number;
  updatedAt: string;
}

export type FardPrayerCode = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type SunnahPrayerCode =
  | 'sunnah_fajr'
  | 'sunnah_dhuhr'
  | 'sunnah_dhuhr_after'
  | 'sunnah_asr'
  | 'sunnah_maghrib'
  | 'sunnah_isha';
export type NaflPrayerCode = 'duha' | 'witr' | 'qiyam' | 'taraweeh';
export type PrayerCode = FardPrayerCode | SunnahPrayerCode | NaflPrayerCode;

export type PrayerStatus = 'in_jamaah' | 'on_time' | 'late' | 'missed';

export interface PrayerDailyLog {
  id: string;
  logDate: string; // YYYY-MM-DD
  prayerCode: PrayerCode;
  status: PrayerStatus;
  completedAt: string;
}

export type WorshipSeasonType = 'rajab' | 'shaban' | 'ramadan' | 'dhul_hijjah' | 'custom';

export interface WorshipSeason {
  id: string;
  name: string;
  seasonType: WorshipSeasonType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD >= startDate
  khatmaTargetCount: number;
  isActive: boolean;
  createdAt: string;
}

export type WirdKind = 'azkar_pack' | 'tasbeeh' | 'charity' | 'good_deed' | 'fasting';
export type WirdTimeSlot =
  | 'fajr_morning'
  | 'daytime'
  | 'before_maghrib'
  | 'evening_night'
  | 'anytime';
export type WirdScheduleScope = 'daily' | 'friday' | 'mon_thu' | 'white_days' | 'season_only';

export interface WirdTarget {
  id: string;
  seasonId?: string | null;
  kind: WirdKind;
  codeOrKey: string;
  title: string;
  timeSlot: WirdTimeSlot;
  scheduleScope: WirdScheduleScope;
  targetCount: number;
  minTarget: number;
  sortOrder: number;
  isActive: boolean;
}

export interface WirdLog {
  id: string;
  wirdId?: string | null;
  logDate: string; // YYYY-MM-DD
  completedCount: number;
  durationSeconds: number;
  charityAmount?: number | null;
  note?: string | null;
  operationId: string;
  completedAt: string;
}

export interface QuranHifzTracker {
  id: string;
  surahNumber: number; // 1..114
  fromAyah: number;
  toAyah: number;
  fromPage: number; // 1..604
  toPage: number; // 1..604
  strengthLevel: number; // 1..5
  intervalDays: number; // > 0
  lastReviewedAt?: string | null;
  nextReviewDate: string; // YYYY-MM-DD
  memorizedAt: string; // YYYY-MM-DD
}

export type QuranActivityType = 'hifz' | 'revision' | 'tilawah';
export type QuranQualityRating = 'solid' | 'good' | 'needs_review';

export interface QuranLog {
  id: string;
  seasonId?: string | null;
  hifzTrackerId?: string | null;
  logDate: string; // YYYY-MM-DD
  activityType: QuranActivityType;
  surahNumber?: number | null;
  fromAyah?: number | null;
  toAyah?: number | null;
  fromPage?: number | null;
  toPage?: number | null;
  pagesCount: number;
  qualityRating?: QuranQualityRating | null;
  note?: string | null;
  createdAt: string;
}

export type LearningItemType = 'course' | 'book';
export type LearningUnitLabel = 'lesson' | 'lecture' | 'page' | 'chapter';
export type LearningItemStatus = 'active' | 'later' | 'completed' | 'archived';

export interface LearningItem {
  id: string;
  spaceId: string; // e.g., 'worship', 'work'
  goalPlanId?: string | null;
  itemType: LearningItemType;
  title: string;
  authorOrTeacher?: string | null;
  totalUnits: number;
  completedUnits: number;
  unitLabel: LearningUnitLabel;
  status: LearningItemStatus;
  targetDailyUnits: number;
  lastStudiedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LearningLog {
  id: string;
  learningItemId: string;
  logDate: string; // YYYY-MM-DD
  unitsCompleted: number;
  reflectionNote?: string | null;
  loggedAt: string;
}
