import { RoutineDatabase } from '../../../db/database';
import {
  calcProtectedWorshipStreak,
  calcWorshipThreeRings,
  computeLearningForecast,
  computeSeasonalKhatmaPace,
  computeSpacedRepetitionNext,
  getActiveWirdsForSeason,
} from '../data/worshipCalc';
import {
  WORSHIP_SETTINGS_ID,
  createDefaultSeasons,
  createDefaultWirdTargets,
  createDefaultWorshipSettings,
} from '../data/worshipDefaults';
import { WORSHIP_MIGRATION_FLAG, ensureWorshipV2Ready } from '../data/worshipMigration';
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

  return results;
}
