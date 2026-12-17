import { RoutineDatabase } from '../../../db/database';
import {
  calcProtectedWorshipStreak,
  calcWorshipThreeRings,
  computeLearningForecast,
  computeSeasonalKhatmaPace,
  computeSpacedRepetitionNext,
  computeWorshipNowHero,
  getActiveWirdsForSeason,
  getCurrentWorshipTimeSlot,
  getQuickAzkarShortcutForNow,
  getTimeSlotDisplayPriority,
} from '../data/worshipCalc';
import {
  WORSHIP_SETTINGS_ID,
  createDefaultSeasons,
  createDefaultWirdTargets,
  createDefaultWorshipSettings,
} from '../data/worshipDefaults';
import { WORSHIP_MIGRATION_FLAG, ensureWorshipV2Ready } from '../data/worshipMigration';
import {
  computeLearningWeeklyMilestones,
  computeNextHalaqahSession,
  computeStaleMemorizedSegments,
  computeWorshipSmartNudges,
  createDefaultHalaqahPlan,
  rebalanceLearningPacingPlan,
  type LearningPacingPlan,
} from '../data/worshipCompanionStore';
import type { LearningItem, QuranHifzTracker, QuranLog } from '../types';

export interface WorshipTestResult {
  name: string;
  passed: boolean;
  error?: string;
}

function assert(condition: unknown, message: string): void {
  if (!condition) throw new Error(message);
}

function createMemoryStorage(initial: Record<string, string>) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    entries: () => Array.from(map.entries()),
  };
}

export async function runWorshipV2Tests(): Promise<WorshipTestResult[]> {
  const results: WorshipTestResult[] = [];

  const runCase = async (name: string, fn: () => Promise<void> | void) => {
    try {
      await fn();
      results.push({ name, passed: true });
    } catch (error) {
      results.push({
        name,
        passed: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };

  await runCase('worship-v2: idempotent localStorage migration to Dexie v13', async () => {
    const testDb = new RoutineDatabase(`LifeOS_worship_v2_test_${Date.now()}_${Math.random()}`);
    try {
      const storage = createMemoryStorage({
        routine_prayer_city: 'alexandria',
        routine_quran_target: '10',
        routine_quran_bookmark_surah: 'سورة آل عمران',
        routine_quran_bookmark_page: '55',
        'routine_prayers_2026-12-10': JSON.stringify({
          fajr: { fard: true, jamaah: true, sunnah: true },
          dhuhr: { fard: true, jamaah: false, sunnah: false },
        }),
        'routine_prayers_2026-12-10_nawafil': JSON.stringify({
          duha: true,
          witr: true,
        }),
        'routine_quran_2026-12-10': '6',
        routine_tasbeeh_today: '66',
      });

      await ensureWorshipV2Ready(testDb, storage, '2026-12-12');

      const settings = await testDb.worshipSettings.get(WORSHIP_SETTINGS_ID);
      assert(settings?.prayerCity === 'alexandria', 'prayerCity should migrate');
      assert(settings?.quranDailyGoalPages === 10, 'quranDailyGoalPages should migrate');
      assert(settings?.quranCurrentSurah === 3, 'quranCurrentSurah should map to Al-Imran');
      assert(settings?.quranCurrentPage === 55, 'quranCurrentPage should migrate');

      const prayers = await testDb.prayerDailyLogs.where('logDate').equals('2026-12-10').toArray();
      assert(prayers.find((p) => p.prayerCode === 'fajr')?.status === 'in_jamaah', 'fajr jamaah');
      assert(prayers.find((p) => p.prayerCode === 'dhuhr')?.status === 'on_time', 'dhuhr on_time');
      assert(prayers.some((p) => p.prayerCode === 'sunnah_fajr'), 'sunnah_fajr');
      assert(prayers.some((p) => p.prayerCode === 'duha'), 'duha');
      assert(prayers.some((p) => p.prayerCode === 'witr'), 'witr');

      const qLogs = await testDb.quranLogs.where('logDate').equals('2026-12-10').toArray();
      assert(qLogs.length === 1 && qLogs[0].pagesCount === 6, 'quran log migrated');

      const wLogs = await testDb.wirdLogs.where('logDate').equals('2026-12-12').toArray();
      assert(wLogs.length === 1 && wLogs[0].completedCount === 66, 'tasbeeh log migrated');

      assert(storage.getItem(WORSHIP_MIGRATION_FLAG) === 'done', 'migration flag set');
      assert(storage.getItem('routine_prayers_2026-12-10') !== null, 'legacy key preserved');

      await ensureWorshipV2Ready(testDb, storage, '2026-12-12');
      assert((await testDb.quranLogs.count()) === 1, 'idempotent quranLogs');
      assert((await testDb.wirdLogs.count()) === 1, 'idempotent wirdLogs');
    } finally {
      testDb.close();
      await testDb.delete();
    }
  });

  await runCase('worship-v2: 3 daily rings with minTarget protection & seasonal filtering', () => {
    const todayStr = '2026-12-12';
    const settings = createDefaultWorshipSettings();
    const seasons = createDefaultSeasons(todayStr);
    const ramadan = seasons.find((s) => s.seasonType === 'ramadan')!;
    const wirds = createDefaultWirdTargets();

    const normalWirds = getActiveWirdsForSeason(wirds, null);
    const ramadanWirds = getActiveWirdsForSeason(wirds, ramadan);
    assert(ramadanWirds.length > normalWirds.length, 'ramadan reveals seasonal wirds');

    const rings = calcWorshipThreeRings({
      todayStr,
      settings,
      activeSeason: null,
      prayerLogs: [
        { id: '1', logDate: todayStr, prayerCode: 'fajr', status: 'in_jamaah', completedAt: '' },
        { id: '2', logDate: todayStr, prayerCode: 'dhuhr', status: 'on_time', completedAt: '' },
      ],
      azkarLogs: [],
      wirdTargets: wirds,
      wirdLogs: [
        {
          id: 'wl1',
          wirdId: 'wird_tasbeeh_subhanallah',
          logDate: todayStr,
          completedCount: 33,
          durationSeconds: 40,
          operationId: 'op1',
          completedAt: '',
        },
        {
          id: 'wl2',
          wirdId: 'wird_daily_charity',
          logDate: todayStr,
          completedCount: 1,
          durationSeconds: 0,
          charityAmount: 50,
          operationId: 'op2',
          completedAt: '',
        },
      ],
      quranLogs: [
        {
          id: 'ql1',
          logDate: todayStr,
          activityType: 'revision',
          pagesCount: 2,
          createdAt: '',
        },
      ],
      learningLogs: [
        {
          id: 'll1',
          learningItemId: 'item1',
          logDate: todayStr,
          unitsCompleted: 1,
          reflectionNote: 'اسم الله اللطيف',
          loggedAt: '',
        },
      ],
    });

    assert(rings.prayersDone === 2, '2 prayers done');
    assert(rings.protectedByMinTarget === true, 'minTarget grace active');
    assert(rings.hasRevisionOrHifzToday === true, 'revision counted');
    assert(rings.quranPct >= 75, 'quran ring boosted by revision');
    assert(rings.learningAndCharityPct === 100, 'learning and charity ring 100%');
  });

  await runCase('worship-v2: spaced repetition intervals (1d / 5d / 14d)', () => {
    const baseTracker: QuranHifzTracker = {
      id: 'h1',
      surahNumber: 2,
      fromAyah: 1,
      toAyah: 29,
      fromPage: 2,
      toPage: 5,
      strengthLevel: 3,
      intervalDays: 5,
      nextReviewDate: '2026-12-12',
      memorizedAt: '2026-12-01',
    };

    const needsReview = computeSpacedRepetitionNext(baseTracker, 'needs_review', '2026-12-12');
    assert(needsReview.intervalDays === 1 && needsReview.nextReviewDate === '2026-12-13', '1 day');

    const good = computeSpacedRepetitionNext(baseTracker, 'good', '2026-12-12');
    assert(good.intervalDays === 5 && good.nextReviewDate === '2026-12-17', '5 days');

    const solid = computeSpacedRepetitionNext(baseTracker, 'solid', '2026-12-12');
    assert(solid.intervalDays === 14 && solid.nextReviewDate === '2026-12-26' && solid.strengthLevel === 5, '14 days');
  });

  await runCase('worship-v2: learning forecast, 4-day nudge, seasonal khatma pace & streak', () => {
    const course: LearningItem = {
      id: 'c1',
      spaceId: 'worship',
      itemType: 'course',
      title: 'السيرة النبوية',
      totalUnits: 24,
      completedUnits: 12,
      unitLabel: 'lecture',
      status: 'active',
      targetDailyUnits: 1,
      lastStudiedAt: '2026-12-07T10:00:00.000Z',
      createdAt: '2026-11-01T10:00:00.000Z',
      updatedAt: '2026-12-07T10:00:00.000Z',
    };

    const forecast = computeLearningForecast(course, '2026-12-12');
    assert(forecast.percent === 50 && forecast.estimatedDays === 12, 'forecast accuracy');
    assert(forecast.needsGentleNudge === true, '4-day gentle nudge triggers');

    const ramadan = createDefaultSeasons('2026-12-12').find((s) => s.seasonType === 'ramadan')!;
    const logs: QuranLog[] = [
      { id: 'q1', seasonId: ramadan.id, logDate: '2026-12-12', activityType: 'tilawah', pagesCount: 8, createdAt: '' },
    ];
    const pace = computeSeasonalKhatmaPace(ramadan, logs, '2026-12-12');
    assert(pace.totalTargetPages === 1208 && pace.pagesPerDayNeeded === 40, 'ramadan 2 khatmas pace');

    const streak = calcProtectedWorshipStreak({
      todayStr: '2026-12-12',
      prayerLogs: [
        { id: 'p1', logDate: '2026-12-12', prayerCode: 'fajr', status: 'on_time', completedAt: '' },
        { id: 'p2', logDate: '2026-12-11', prayerCode: 'fajr', status: 'on_time', completedAt: '' },
      ],
      azkarLogs: [],
      wirdLogs: [],
      quranLogs: [{ id: 'q2', logDate: '2026-12-10', activityType: 'tilawah', pagesCount: 2, createdAt: '' }],
    });
    assert(streak === 3, '3-day streak');
  });

  await runCase('worship-v2: time-aware slot sorting, Now Hero & quick Adhkar shortcut', () => {
    const pt = {
      fajr: new Date(2026, 11, 16, 5, 10),
      sunrise: new Date(2026, 11, 16, 6, 40),
      dhuhr: new Date(2026, 11, 16, 11, 55),
      asr: new Date(2026, 11, 16, 14, 40),
      maghrib: new Date(2026, 11, 16, 17, 0),
      isha: new Date(2026, 11, 16, 18, 25),
    };

    const morningSlot = getCurrentWorshipTimeSlot(pt, new Date(2026, 11, 16, 7, 30));
    const eveningSlot = getCurrentWorshipTimeSlot(pt, new Date(2026, 11, 16, 15, 30));
    const nightSlot = getCurrentWorshipTimeSlot(pt, new Date(2026, 11, 16, 21, 0));
    assert(morningSlot === 'fajr_morning', 'morning time maps to fajr_morning');
    assert(eveningSlot === 'before_maghrib', 'asr-maghrib maps to before_maghrib');
    assert(nightSlot === 'evening_night', 'post-isha maps to evening_night');

    // In the evening, before_maghrib must rank before fajr_morning
    assert(
      getTimeSlotDisplayPriority('before_maghrib', 'before_maghrib') <
        getTimeSlotDisplayPriority('fajr_morning', 'before_maghrib'),
      'evening slot prioritized above morning slot in evening'
    );

    const wirds = createDefaultWirdTargets();
    const eveningHero = computeWorshipNowHero({
      currentSlot: 'before_maghrib',
      visibleWirds: wirds,
      isWirdDone: () => false,
      azkarLogs: [],
      todayStr: '2026-12-16',
      completedPrayerCodes: new Set(),
      quranPagesToday: 0,
      quranTargetToday: 4,
    });
    assert(eveningHero.action.type === 'azkar' && eveningHero.action.categoryKey === 'evening', 'evening hero suggests evening azkar');

    // Once evening azkar is done, hero transitions to next evening wird
    const nextHero = computeWorshipNowHero({
      currentSlot: 'before_maghrib',
      visibleWirds: wirds,
      isWirdDone: (w) => w.codeOrKey === 'evening',
      azkarLogs: [],
      todayStr: '2026-12-16',
      completedPrayerCodes: new Set(),
      quranPagesToday: 0,
      quranTargetToday: 4,
    });
    assert(nextHero.action.type === 'tasbeeh', 'transitions smoothly to next evening wird');

    const shortcut = getQuickAzkarShortcutForNow({
      prayerTimes: pt,
      now: new Date(2026, 11, 16, 7, 30),
      isMorningDone: false,
      isEveningDone: false,
      isSleepingDone: false,
    });
    assert(shortcut.categoryKey === 'morning' && !shortcut.isDone, 'morning shortcut picked in morning');
  });

  await runCase('worship-v2: flexible Halaqah schedule, weekly learning milestones & smart nudges', () => {
    // 2026-12-16 is a Wednesday (getDay() === 3). Thursday (4) is 1 day away!
    const thuOnly = computeNextHalaqahSession([4], '2026-12-16');
    assert(thuOnly.daysUntil === 1 && thuOnly.isUrgent, 'Wednesday -> Thursday is 1 day urgent');

    // On Friday 2026-12-18 (getDay() === 5), Mon+Thu ([1, 4]) picks Monday (3 days away) instead of Thursday (6 days)
    const monThu = computeNextHalaqahSession([1, 4], '2026-12-18');
    assert(monThu.nextDayOfWeek === 1 && monThu.daysUntil === 3, 'Mon+Thu schedule picks closest upcoming Monday');

    // Stale Surahs radar sorts oldest reviewed first
    const trackers: QuranHifzTracker[] = [
      {
        id: 't_recent',
        surahNumber: 18,
        fromAyah: 1,
        toAyah: 110,
        fromPage: 293,
        toPage: 304,
        strengthLevel: 4,
        intervalDays: 14,
        lastReviewedAt: '2026-12-14T10:00:00Z',
        nextReviewDate: '2026-12-28',
        memorizedAt: '2026-11-01',
      },
      {
        id: 't_oldest',
        surahNumber: 67,
        fromAyah: 1,
        toAyah: 30,
        fromPage: 562,
        toPage: 564,
        strengthLevel: 4,
        intervalDays: 14,
        lastReviewedAt: '2026-11-25T10:00:00Z',
        nextReviewDate: '2026-12-09',
        memorizedAt: '2026-10-01',
      },
    ];
    const stale = computeStaleMemorizedSegments(trackers, '2026-12-16');
    assert(stale[0].tracker.id === 't_oldest' && stale[0].daysSinceReview >= 20, 'oldest unreviewed surah ranked first');

    // Weekly learning milestones: 20 lessons in 1 month (28 days = 4 weeks -> 5 lessons/week)
    const course: LearningItem = {
      id: 'c_fiqh',
      spaceId: 'worship',
      itemType: 'course',
      title: 'فقه العبادات',
      totalUnits: 20,
      completedUnits: 1,
      unitLabel: 'lesson',
      status: 'active',
      targetDailyUnits: 1,
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    };
    const plan: LearningPacingPlan = {
      itemId: 'c_fiqh',
      preset: '1m',
      durationDays: 28,
      startDate: '2026-12-12',
      baselineUnits: 0,
    };
    // 4 days into Week 1 (2026-12-16) with only 1/5 done -> triggers early mid-week warning!
    const ms = computeLearningWeeklyMilestones(course, plan, '2026-12-16');
    assert(ms.totalWeeks === 4 && ms.weeklyQuota === 5, '20 lessons / 4 weeks = 5 per week');
    assert(ms.isEarlyMidWeekWarning, 'detects early mid-week drift before week ends');

    const rebalanced = rebalanceLearningPacingPlan(course, plan, 'extend_week', '2026-12-16');
    assert(rebalanced.baselineUnits === 1 && (rebalanced.durationDays ?? 0) > 24, 'extend_week rebalances baseline and adds 7 days');

    // Unified Smart Nudges + Demo Preview mode
    const demoNudges = computeWorshipSmartNudges({
      todayStr: '2026-12-16',
      settings: createDefaultWorshipSettings(),
      halaqahPlan: createDefaultHalaqahPlan(),
      hifzTrackers: trackers,
      quranLogs: [],
      learningItems: [course],
      pacingPlans: { c_fiqh: plan },
      demoPreview: true,
    });
    assert(demoNudges.length === 4 && demoNudges.every((n) => n.isDemo), 'demoPreview generates all 4 preview alert scenarios');

    const realNudges = computeWorshipSmartNudges({
      todayStr: '2026-12-16',
      settings: createDefaultWorshipSettings(),
      halaqahPlan: {
        ...createDefaultHalaqahPlan(),
        sessionDays: [4],
        newHifz: {
          surahNumber: 3,
          fromAyah: 1,
          toAyah: 15,
          fromPage: 50,
          toPage: 51,
          targetReps: 5,
          completedReps: 1,
          lastRepDate: '2026-12-12',
          isReady: false,
        },
      },
      hifzTrackers: trackers,
      quranLogs: [],
      learningItems: [course],
      pacingPlans: { c_fiqh: plan },
      demoPreview: false,
    });
    assert(
      realNudges.some((n) => n.category === 'halaqah') &&
        realNudges.some((n) => n.category === 'learning') &&
        realNudges.some((n) => n.category === 'stale_surah'),
      'real smart nudges surface approaching Halaqah, early course milestone drift, and stale surah'
    );
  });

  return results;
}
