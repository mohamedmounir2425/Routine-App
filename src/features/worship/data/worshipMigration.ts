import { db, type RoutineDatabase } from '../../../db/database';
import { workspaceStorage, workspaceStorageEntries } from '../../../db/workspaceScope';
import { getLocalDateString } from '../../../utils/dateUtils';
import { PRESET_CITIES } from '../prayers/prayerTimesEngine';
import type {
  PrayerCode,
  PrayerDailyLog,
  QuranLog,
  WirdLog,
  WorshipSettings,
} from '../types';
import { findSurahNumberByName } from './surahMeta';
import {
  WORSHIP_SETTINGS_ID,
  createDefaultSeasons,
  createDefaultWirdTargets,
  createDefaultWorshipSettings,
} from './worshipDefaults';

export const WORSHIP_MIGRATION_FLAG = 'worship_v2_dexie_migrated_v1';

interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  entries?: () => Array<[string, string]>;
}

const defaultStorageAdapter: StorageLike = {
  getItem: (k) => workspaceStorage.getItem(k),
  setItem: (k, v) => workspaceStorage.setItem(k, v),
  entries: () => workspaceStorageEntries(),
};

let migrationPromise: Promise<void> | null = null;

/**
 * Idempotent one-time migration from legacy workspaceStorage keys to Dexie v13 tables,
 * plus safe seeding of default Worship settings, seasons, and calm daily wirds.
 * Never deletes legacy localStorage keys so rollback/compatibility stays 100% safe.
 */
export async function ensureWorshipV2Ready(
  database: RoutineDatabase = db,
  storage: StorageLike = defaultStorageAdapter,
  todayStr: string = getLocalDateString()
): Promise<void> {
  if (database === db && migrationPromise) {
    return migrationPromise;
  }

  const run = async () => {
    const nowIso = new Date().toISOString();

    await database.transaction(
      'rw',
      [
        database.worshipSettings,
        database.prayerDailyLogs,
        database.worshipSeasons,
        database.wirdTargets,
        database.wirdLogs,
        database.quranLogs,
      ],
      async () => {
        // 1. Ensure WorshipSettings (migrating legacy prayer city/coords & quran bookmark/target)
        let settings = await database.worshipSettings.get(WORSHIP_SETTINGS_ID);
        if (!settings) {
          settings = createDefaultWorshipSettings(nowIso);

          const savedCityId = storage.getItem('routine_prayer_city');
          const savedCoordsRaw = storage.getItem('routine_prayer_coords');
          if (savedCityId && savedCityId !== 'custom') {
            const preset = PRESET_CITIES.find((c) => c.id === savedCityId);
            if (preset) {
              settings.prayerCity = preset.id;
              settings.prayerLatitude = preset.latitude;
              settings.prayerLongitude = preset.longitude;
              settings.calculationMethod = preset.method;
            }
          } else if (savedCoordsRaw) {
            try {
              const parsed = JSON.parse(savedCoordsRaw);
              if (typeof parsed.latitude === 'number' && typeof parsed.longitude === 'number') {
                settings.prayerCity = parsed.cityName || 'custom';
                settings.prayerLatitude = parsed.latitude;
                settings.prayerLongitude = parsed.longitude;
              }
            } catch {
              // ignore malformed legacy coords
            }
          }

          const savedQuranTarget = storage.getItem('routine_quran_target');
          if (savedQuranTarget) {
            const parsedTarget = parseInt(savedQuranTarget, 10);
            if (Number.isFinite(parsedTarget) && parsedTarget > 0) {
              settings.quranDailyGoalPages = parsedTarget;
            }
          }

          const savedSurahName = storage.getItem('routine_quran_bookmark_surah');
          if (savedSurahName) {
            settings.quranCurrentSurah = findSurahNumberByName(savedSurahName);
          }

          const savedPage = storage.getItem('routine_quran_bookmark_page');
          if (savedPage) {
            const parsedPage = parseInt(savedPage, 10);
            if (Number.isFinite(parsedPage) && parsedPage >= 1 && parsedPage <= 604) {
              settings.quranCurrentPage = parsedPage;
            }
          }

          await database.worshipSettings.put(settings as WorshipSettings);
        }

        // 2. Seed default seasons if none exist
        const seasonsCount = await database.worshipSeasons.count();
        if (seasonsCount === 0) {
          await database.worshipSeasons.bulkPut(createDefaultSeasons(todayStr, nowIso));
        }

        // 3. Seed default calm wird targets if none exist
        const wirdsCount = await database.wirdTargets.count();
        if (wirdsCount === 0) {
          await database.wirdTargets.bulkPut(createDefaultWirdTargets());
        }

        // 4. Migrate legacy localStorage daily logs (once per workspace)
        if (storage.getItem(WORSHIP_MIGRATION_FLAG) !== 'done') {
          const entries = storage.entries ? storage.entries() : [];
          const prayerLogsToPut: PrayerDailyLog[] = [];
          const quranLogsToPut: QuranLog[] = [];
          const wirdLogsToPut: WirdLog[] = [];

          const validFardIds: Array<'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha'> = [
            'fajr',
            'dhuhr',
            'asr',
            'maghrib',
            'isha',
          ];

          for (const [key, rawValue] of entries) {
            // Legacy fard/jamaah/sunnah: routine_prayers_YYYY-MM-DD
            const prayerMatch = key.match(/^routine_prayers_(\d{4}-\d{2}-\d{2})$/);
            if (prayerMatch) {
              const logDate = prayerMatch[1];
              try {
                const parsed = JSON.parse(rawValue) as Record<
                  string,
                  { fard?: boolean; jamaah?: boolean; sunnah?: boolean }
                >;
                for (const pid of validFardIds) {
                  const rec = parsed?.[pid];
                  if (!rec) continue;
                  if (rec.fard) {
                    const id = `prayer_${logDate}_${pid}`;
                    const existing = await database.prayerDailyLogs.get(id);
                    if (!existing) {
                      prayerLogsToPut.push({
                        id,
                        logDate,
                        prayerCode: pid,
                        status: rec.jamaah ? 'in_jamaah' : 'on_time',
                        completedAt: `${logDate}T12:00:00.000Z`,
                      });
                    }
                  }
                  if (rec.sunnah) {
                    const sunnahCode = `sunnah_${pid}` as PrayerCode;
                    const id = `prayer_${logDate}_${sunnahCode}`;
                    const existing = await database.prayerDailyLogs.get(id);
                    if (!existing) {
                      prayerLogsToPut.push({
                        id,
                        logDate,
                        prayerCode: sunnahCode,
                        status: 'on_time',
                        completedAt: `${logDate}T12:00:00.000Z`,
                      });
                    }
                  }
                }
              } catch {
                // ignore malformed legacy prayer JSON
              }
              continue;
            }

            // Legacy nawafil: routine_prayers_YYYY-MM-DD_nawafil
            const nawafilMatch = key.match(/^routine_prayers_(\d{4}-\d{2}-\d{2})_nawafil$/);
            if (nawafilMatch) {
              const logDate = nawafilMatch[1];
              try {
                const parsed = JSON.parse(rawValue) as Record<string, boolean>;
                for (const nafl of ['duha', 'witr', 'qiyam'] as const) {
                  if (parsed?.[nafl]) {
                    const id = `prayer_${logDate}_${nafl}`;
                    const existing = await database.prayerDailyLogs.get(id);
                    if (!existing) {
                      prayerLogsToPut.push({
                        id,
                        logDate,
                        prayerCode: nafl,
                        status: 'on_time',
                        completedAt: `${logDate}T12:00:00.000Z`,
                      });
                    }
                  }
                }
              } catch {
                // ignore malformed legacy nawafil JSON
              }
              continue;
            }

            // Legacy quran pages: routine_quran_YYYY-MM-DD
            const quranMatch = key.match(/^routine_quran_(\d{4}-\d{2}-\d{2})$/);
            if (quranMatch) {
              const logDate = quranMatch[1];
              const pages = parseInt(rawValue, 10);
              if (Number.isFinite(pages) && pages > 0) {
                const id = `quran_legacy_${logDate}`;
                const existing = await database.quranLogs.get(id);
                if (!existing) {
                  quranLogsToPut.push({
                    id,
                    seasonId: null,
                    hifzTrackerId: null,
                    logDate,
                    activityType: 'tilawah',
                    surahNumber: settings.quranCurrentSurah,
                    fromAyah: null,
                    toAyah: null,
                    fromPage: null,
                    toPage: null,
                    pagesCount: pages,
                    qualityRating: null,
                    note: 'مرحّل من سجل القرآن السابق',
                    createdAt: `${logDate}T12:00:00.000Z`,
                  });
                }
              }
              continue;
            }

            // Legacy tasbeeh count for today: routine_tasbeeh_today
            if (key === 'routine_tasbeeh_today') {
              const count = parseInt(rawValue, 10);
              if (Number.isFinite(count) && count > 0) {
                const opId = `legacy_tasbeeh_${todayStr}`;
                const existing = await database.wirdLogs.where('operationId').equals(opId).first();
                if (!existing) {
                  wirdLogsToPut.push({
                    id: `wird_log_${opId}`,
                    wirdId: 'wird_tasbeeh_subhanallah',
                    logDate: todayStr,
                    completedCount: count,
                    durationSeconds: 0,
                    charityAmount: null,
                    note: 'مرحّل من السبحة السابقة',
                    operationId: opId,
                    completedAt: nowIso,
                  });
                }
              }
            }
          }

          if (prayerLogsToPut.length > 0) {
            await database.prayerDailyLogs.bulkPut(prayerLogsToPut);
          }
          if (quranLogsToPut.length > 0) {
            await database.quranLogs.bulkPut(quranLogsToPut);
          }
          if (wirdLogsToPut.length > 0) {
            await database.wirdLogs.bulkPut(wirdLogsToPut);
          }

          storage.setItem(WORSHIP_MIGRATION_FLAG, 'done');
        }
      }
    );
  };

  if (database === db) {
    migrationPromise = run().catch((err) => {
      migrationPromise = null;
      throw err;
    });
    return migrationPromise;
  }

  return run();
}

export function resetWorshipMigrationCache(): void {
  migrationPromise = null;
}
