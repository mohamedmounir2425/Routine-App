import { db, type PendingSyncItem } from '../../../db/database';
import { SYNC_ENTITIES, type SyncRow } from '../../../db/syncEntities';
import { queueMutation } from '../../../db/syncQueue';
import { CURRENT_WORKSPACE } from '../../../db/workspaceScope';
import { getLocalDateString } from '../../../utils/dateUtils';
import type {
  AzkarLog,
  LearningItem,
  LearningItemType,
  LearningLog,
  LearningUnitLabel,
  PrayerCode,
  PrayerDailyLog,
  PrayerStatus,
  QuranHifzTracker,
  QuranLog,
  QuranQualityRating,
  WirdKind,
  WirdLog,
  WirdScheduleScope,
  WirdTarget,
  WirdTimeSlot,
  WorshipSeason,
  WorshipSeasonType,
  WorshipSettings,
} from '../types';
import { computeSpacedRepetitionNext } from './worshipCalc';
import { WORSHIP_SETTINGS_ID, createDefaultWorshipSettings } from './worshipDefaults';
import { ensureWorshipV2Ready } from './worshipMigration';

function getCurrentUserId(): string | null {
  if (CURRENT_WORKSPACE.startsWith('user:')) {
    return CURRENT_WORKSPACE.slice(5);
  }
  return null;
}

async function enqueueCloudSync(
  cloudTable: PendingSyncItem['table'],
  record: object,
  action: 'upsert' | 'delete' = 'upsert'
): Promise<void> {
  const userId = getCurrentUserId();
  if (!userId) return;
  const entity = SYNC_ENTITIES.find((e) => e.cloud === cloudTable);
  if (!entity) return;

  try {
    const payload = action === 'upsert' ? entity.toCloud(userId, record as SyncRow) : null;
    const entityId =
      action === 'upsert' && payload
        ? String(payload.id)
        : cloudTable === 'worship_settings'
          ? userId
          : String((record as SyncRow).id);

    await queueMutation({
      table: cloudTable,
      entityId,
      action,
      data: payload,
      userId,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.warn(`Could not queue sync for ${cloudTable}:`, err);
  }
}

export interface WorshipSnapshot {
  todayStr: string;
  settings: WorshipSettings;
  seasons: WorshipSeason[];
  activeSeason: WorshipSeason | null;
  prayerLogs: PrayerDailyLog[];
  azkarLogs: AzkarLog[];
  wirdTargets: WirdTarget[];
  wirdLogs: WirdLog[];
  hifzTrackers: QuranHifzTracker[];
  quranLogs: QuranLog[];
  learningItems: LearningItem[];
  learningLogs: LearningLog[];
}

export async function loadWorshipSnapshot(todayStr: string = getLocalDateString()): Promise<WorshipSnapshot> {
  await ensureWorshipV2Ready(db, undefined, todayStr);

  const [
    settingsRow,
    seasons,
    prayerLogs,
    azkarLogs,
    wirdTargets,
    wirdLogs,
    hifzTrackers,
    quranLogs,
    learningItems,
    learningLogs,
  ] = await Promise.all([
    db.worshipSettings.get(WORSHIP_SETTINGS_ID),
    db.worshipSeasons.toArray(),
    db.prayerDailyLogs.toArray(),
    db.azkarLogs.toArray(),
    db.wirdTargets.toArray(),
    db.wirdLogs.toArray(),
    db.quranHifzTracker.toArray(),
    db.quranLogs.toArray(),
    db.learningItems.where('spaceId').equals('worship').toArray(),
    db.learningLogs.toArray(),
  ]);

  const settings = settingsRow ?? createDefaultWorshipSettings();
  const activeSeason = seasons.find((s) => s.isActive) ?? null;

  return {
    todayStr,
    settings,
    seasons,
    activeSeason,
    prayerLogs,
    azkarLogs,
    wirdTargets,
    wirdLogs,
    hifzTrackers,
    quranLogs,
    learningItems,
    learningLogs,
  };
}

// ==========================================
// SETTINGS
// ==========================================
export async function updateWorshipSettings(
  partial: Partial<Omit<WorshipSettings, 'id'>>
): Promise<WorshipSettings> {
  await ensureWorshipV2Ready();
  const existing = (await db.worshipSettings.get(WORSHIP_SETTINGS_ID)) ?? createDefaultWorshipSettings();
  const updated: WorshipSettings = {
    ...existing,
    ...partial,
    id: WORSHIP_SETTINGS_ID,
    updatedAt: new Date().toISOString(),
  };
  await db.worshipSettings.put(updated);
  await enqueueCloudSync('worship_settings', updated, 'upsert');
  return updated;
}

// ==========================================
// SEASONS
// ==========================================
export async function setActiveWorshipSeason(seasonId: string | null): Promise<void> {
  await ensureWorshipV2Ready();
  const seasons = await db.worshipSeasons.toArray();
  const changed: WorshipSeason[] = [];
  for (const s of seasons) {
    const nextActive = seasonId !== null && s.id === seasonId;
    if (s.isActive !== nextActive) {
      const updated = { ...s, isActive: nextActive };
      changed.push(updated);
    }
  }
  if (changed.length > 0) {
    await db.worshipSeasons.bulkPut(changed);
    for (const s of changed) {
      await enqueueCloudSync('worship_seasons', s, 'upsert');
    }
  }
}

export async function createCustomWorshipSeason(input: {
  name: string;
  seasonType: WorshipSeasonType;
  startDate: string;
  endDate: string;
  khatmaTargetCount: number;
  activate?: boolean;
}): Promise<WorshipSeason> {
  await ensureWorshipV2Ready();
  const season: WorshipSeason = {
    id: `season_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: input.name.trim(),
    seasonType: input.seasonType,
    startDate: input.startDate,
    endDate: input.endDate >= input.startDate ? input.endDate : input.startDate,
    khatmaTargetCount: Math.max(1, input.khatmaTargetCount),
    isActive: false,
    createdAt: new Date().toISOString(),
  };
  await db.worshipSeasons.put(season);
  await enqueueCloudSync('worship_seasons', season, 'upsert');
  if (input.activate) {
    await setActiveWorshipSeason(season.id);
    season.isActive = true;
  }
  return season;
}

// ==========================================
// PRAYERS (3NF)
// ==========================================
export async function togglePrayerLog(
  prayerCode: PrayerCode,
  logDate: string = getLocalDateString(),
  preferredStatus: PrayerStatus = 'on_time'
): Promise<PrayerDailyLog | null> {
  await ensureWorshipV2Ready();
  const id = `prayer_${logDate}_${prayerCode}`;
  const existing = await db.prayerDailyLogs.get(id);

  if (existing && existing.status !== 'missed') {
    await db.prayerDailyLogs.delete(id);
    await enqueueCloudSync('prayer_daily_logs', existing, 'delete');
    return null;
  }

  const next: PrayerDailyLog = {
    id,
    logDate,
    prayerCode,
    status: preferredStatus,
    completedAt: new Date().toISOString(),
  };
  await db.prayerDailyLogs.put(next);
  await enqueueCloudSync('prayer_daily_logs', next, 'upsert');
  return next;
}

export async function setPrayerLogStatus(
  prayerCode: PrayerCode,
  status: PrayerStatus,
  logDate: string = getLocalDateString()
): Promise<PrayerDailyLog> {
  await ensureWorshipV2Ready();
  const id = `prayer_${logDate}_${prayerCode}`;
  const next: PrayerDailyLog = {
    id,
    logDate,
    prayerCode,
    status,
    completedAt: new Date().toISOString(),
  };
  await db.prayerDailyLogs.put(next);
  await enqueueCloudSync('prayer_daily_logs', next, 'upsert');
  return next;
}

// ==========================================
// WIRDS & TASBEEH & CHARITY
// ==========================================
export async function createWirdTarget(input: {
  title: string;
  kind: WirdKind;
  timeSlot: WirdTimeSlot;
  targetCount: number;
  minTarget?: number;
  scheduleScope?: WirdScheduleScope;
  seasonId?: string | null;
}): Promise<WirdTarget> {
  await ensureWorshipV2Ready();
  const existing = await db.wirdTargets.toArray();
  const maxOrder = existing.reduce((max, w) => Math.max(max, w.sortOrder), 0);
  const targetCount = Math.max(1, input.targetCount);
  const minTarget = Math.min(targetCount, Math.max(1, input.minTarget ?? Math.min(targetCount, 33)));

  const target: WirdTarget = {
    id: `wird_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    seasonId: input.seasonId ?? null,
    kind: input.kind,
    codeOrKey: `${input.kind}_${Date.now()}`,
    title: input.title.trim(),
    timeSlot: input.timeSlot,
    scheduleScope: input.scheduleScope ?? (input.seasonId ? 'season_only' : 'daily'),
    targetCount,
    minTarget,
    sortOrder: maxOrder + 1,
    isActive: true,
  };
  await db.wirdTargets.put(target);
  await enqueueCloudSync('wird_targets', target, 'upsert');
  return target;
}

export async function deleteWirdTarget(id: string): Promise<void> {
  const existing = await db.wirdTargets.get(id);
  if (!existing) return;
  await db.wirdTargets.delete(id);
  await enqueueCloudSync('wird_targets', existing, 'delete');
}

export async function updateWirdTarget(
  id: string,
  updates: Partial<Pick<WirdTarget, 'title' | 'targetCount' | 'minTarget' | 'timeSlot' | 'isActive'>>
): Promise<WirdTarget | null> {
  await ensureWorshipV2Ready();
  const existing = await db.wirdTargets.get(id);
  if (!existing) return null;
  const targetCount = Math.max(1, updates.targetCount ?? existing.targetCount);
  const minTarget = Math.min(targetCount, Math.max(1, updates.minTarget ?? existing.minTarget));
  const updated: WirdTarget = {
    ...existing,
    ...updates,
    title: updates.title !== undefined ? updates.title.trim() || existing.title : existing.title,
    targetCount,
    minTarget,
  };
  await db.wirdTargets.put(updated);
  await enqueueCloudSync('wird_targets', updated, 'upsert');
  return updated;
}

export async function logWirdCompletion(input: {
  wirdId: string;
  logDate?: string;
  completedCount: number;
  durationSeconds?: number;
  charityAmount?: number | null;
  note?: string | null;
  operationId?: string;
}): Promise<WirdLog> {
  await ensureWorshipV2Ready();
  const logDate = input.logDate ?? getLocalDateString();
  const opId =
    input.operationId ?? `wird_${input.wirdId}_${logDate}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  const existing = await db.wirdLogs.where('operationId').equals(opId).first();
  const log: WirdLog = {
    id: existing?.id ?? `wird_log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    wirdId: input.wirdId,
    logDate,
    completedCount: Math.max(0, input.completedCount),
    durationSeconds: Math.max(0, input.durationSeconds ?? 0),
    charityAmount:
      input.charityAmount !== null && input.charityAmount !== undefined && input.charityAmount > 0
        ? input.charityAmount
        : null,
    note: input.note?.trim() || null,
    operationId: opId,
    completedAt: new Date().toISOString(),
  };

  await db.wirdLogs.put(log);
  await enqueueCloudSync('wird_logs', log, 'upsert');
  return log;
}

export async function toggleSimpleWirdToday(
  target: WirdTarget,
  logDate: string = getLocalDateString(),
  extra?: { charityAmount?: number | null; note?: string | null }
): Promise<boolean> {
  await ensureWorshipV2Ready();
  const opId = `daily_toggle_${target.id}_${logDate}`;
  const existing = await db.wirdLogs.where('operationId').equals(opId).first();

  if (existing && !extra?.charityAmount && !extra?.note) {
    await db.wirdLogs.delete(existing.id);
    await enqueueCloudSync('wird_logs', existing, 'delete');
    return false;
  }

  await logWirdCompletion({
    wirdId: target.id,
    logDate,
    completedCount: target.targetCount,
    charityAmount: extra?.charityAmount ?? null,
    note: extra?.note ?? null,
    operationId: opId,
  });
  return true;
}

// ==========================================
// QURAN HIFZ (SPACED REPETITION) & TILAWAH
// ==========================================
export async function addQuranHifzSegment(input: {
  surahNumber: number;
  fromAyah: number;
  toAyah: number;
  fromPage: number;
  toPage: number;
  logDate?: string;
}): Promise<QuranHifzTracker> {
  await ensureWorshipV2Ready();
  const todayStr = input.logDate ?? getLocalDateString();
  const nowIso = new Date().toISOString();
  const fromPage = Math.max(1, Math.min(604, input.fromPage));
  const toPage = Math.max(fromPage, Math.min(604, input.toPage));

  const nextDay = new Date(`${todayStr}T00:00:00`);
  nextDay.setDate(nextDay.getDate() + 1);
  const nextReviewDate = `${nextDay.getFullYear()}-${String(nextDay.getMonth() + 1).padStart(2, '0')}-${String(nextDay.getDate()).padStart(2, '0')}`;

  const tracker: QuranHifzTracker = {
    id: `hifz_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    surahNumber: Math.max(1, Math.min(114, input.surahNumber)),
    fromAyah: Math.max(1, input.fromAyah),
    toAyah: Math.max(input.fromAyah, input.toAyah),
    fromPage,
    toPage,
    strengthLevel: 2,
    intervalDays: 1,
    lastReviewedAt: nowIso,
    nextReviewDate,
    memorizedAt: todayStr,
  };

  await db.quranHifzTracker.put(tracker);
  await enqueueCloudSync('quran_hifz_tracker', tracker, 'upsert');

  const hifzLog: QuranLog = {
    id: `qlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    seasonId: null,
    hifzTrackerId: tracker.id,
    logDate: todayStr,
    activityType: 'hifz',
    surahNumber: tracker.surahNumber,
    fromAyah: tracker.fromAyah,
    toAyah: tracker.toAyah,
    fromPage: tracker.fromPage,
    toPage: tracker.toPage,
    pagesCount: Math.max(1, toPage - fromPage + 1),
    qualityRating: 'good',
    note: null,
    createdAt: nowIso,
  };
  await db.quranLogs.put(hifzLog);
  await enqueueCloudSync('quran_logs', hifzLog, 'upsert');

  return tracker;
}

export async function rateQuranHifzReview(
  trackerId: string,
  rating: QuranQualityRating,
  todayStr: string = getLocalDateString(),
  note?: string
): Promise<QuranHifzTracker | null> {
  await ensureWorshipV2Ready();
  const tracker = await db.quranHifzTracker.get(trackerId);
  if (!tracker) return null;

  const nowIso = new Date().toISOString();
  const next = computeSpacedRepetitionNext(tracker, rating, todayStr);
  const updated: QuranHifzTracker = {
    ...tracker,
    strengthLevel: next.strengthLevel,
    intervalDays: next.intervalDays,
    lastReviewedAt: nowIso,
    nextReviewDate: next.nextReviewDate,
  };

  await db.quranHifzTracker.put(updated);
  await enqueueCloudSync('quran_hifz_tracker', updated, 'upsert');

  const revLog: QuranLog = {
    id: `qlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    seasonId: null,
    hifzTrackerId: updated.id,
    logDate: todayStr,
    activityType: 'revision',
    surahNumber: updated.surahNumber,
    fromAyah: updated.fromAyah,
    toAyah: updated.toAyah,
    fromPage: updated.fromPage,
    toPage: updated.toPage,
    pagesCount: Math.max(1, updated.toPage - updated.fromPage + 1),
    qualityRating: rating,
    note: note?.trim() || null,
    createdAt: nowIso,
  };
  await db.quranLogs.put(revLog);
  await enqueueCloudSync('quran_logs', revLog, 'upsert');

  return updated;
}

export async function batchRateQuranReview(input: {
  trackerIds: string[];
  rating: QuranQualityRating;
  label?: string;
  pagesCount?: number;
  surahNumber?: number;
  todayStr?: string;
}): Promise<number> {
  await ensureWorshipV2Ready();
  const todayStr = input.todayStr ?? getLocalDateString();
  const nowIso = new Date().toISOString();
  let updatedCount = 0;

  for (const id of input.trackerIds) {
    const tracker = await db.quranHifzTracker.get(id);
    if (!tracker) continue;
    const next = computeSpacedRepetitionNext(tracker, input.rating, todayStr);
    const updated: QuranHifzTracker = {
      ...tracker,
      strengthLevel: next.strengthLevel,
      intervalDays: next.intervalDays,
      lastReviewedAt: nowIso,
      nextReviewDate: next.nextReviewDate,
    };
    await db.quranHifzTracker.put(updated);
    await enqueueCloudSync('quran_hifz_tracker', updated, 'upsert');
    updatedCount++;
  }

  const revLog: QuranLog = {
    id: `qlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    seasonId: null,
    hifzTrackerId: input.trackerIds[0] ?? null,
    logDate: todayStr,
    activityType: 'revision',
    surahNumber: input.surahNumber ?? null,
    fromAyah: null,
    toAyah: null,
    fromPage: null,
    toPage: null,
    pagesCount: Math.max(1, input.pagesCount ?? updatedCount * 2),
    qualityRating: input.rating,
    note: input.label ?? null,
    createdAt: nowIso,
  };
  await db.quranLogs.put(revLog);
  await enqueueCloudSync('quran_logs', revLog, 'upsert');

  return updatedCount;
}

export async function recordQuranTilawah(input: {
  pagesCount: number;
  seasonId?: string | null;
  surahNumber?: number;
  fromPage?: number;
  toPage?: number;
  note?: string;
  logDate?: string;
}): Promise<QuranLog> {
  await ensureWorshipV2Ready();
  const todayStr = input.logDate ?? getLocalDateString();
  const settings = (await db.worshipSettings.get(WORSHIP_SETTINGS_ID)) ?? createDefaultWorshipSettings();
  const startPage = input.fromPage ?? settings.quranCurrentPage;
  const endPage = Math.min(604, Math.max(startPage, input.toPage ?? startPage + input.pagesCount - 1));

  const log: QuranLog = {
    id: `qlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    seasonId: input.seasonId ?? null,
    hifzTrackerId: null,
    logDate: todayStr,
    activityType: 'tilawah',
    surahNumber: input.surahNumber ?? settings.quranCurrentSurah,
    fromAyah: null,
    toAyah: null,
    fromPage: startPage,
    toPage: endPage,
    pagesCount: Math.max(1, input.pagesCount),
    qualityRating: null,
    note: input.note?.trim() || null,
    createdAt: new Date().toISOString(),
  };

  await db.quranLogs.put(log);
  await enqueueCloudSync('quran_logs', log, 'upsert');

  // Advance Mushaf bookmark automatically
  const nextPage = endPage >= 604 ? 1 : endPage + 1;
  await updateWorshipSettings({
    quranCurrentPage: nextPage,
    ...(input.surahNumber ? { quranCurrentSurah: input.surahNumber } : {}),
  });

  return log;
}

// ==========================================
// LEARNING ITEMS (COURSES & BOOKS) & REFLECTIONS
// ==========================================
export async function createLearningItem(input: {
  itemType: LearningItemType;
  title: string;
  authorOrTeacher?: string;
  totalUnits: number;
  completedUnits?: number;
  unitLabel: LearningUnitLabel;
  targetDailyUnits?: number;
  spaceId?: string;
}): Promise<LearningItem> {
  await ensureWorshipV2Ready();
  const nowIso = new Date().toISOString();
  const totalUnits = Math.max(1, input.totalUnits);
  const completedUnits = Math.min(totalUnits, Math.max(0, input.completedUnits ?? 0));

  const item: LearningItem = {
    id: `learn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    spaceId: input.spaceId ?? 'worship',
    goalPlanId: null,
    itemType: input.itemType,
    title: input.title.trim(),
    authorOrTeacher: input.authorOrTeacher?.trim() || null,
    totalUnits,
    completedUnits,
    unitLabel: input.unitLabel,
    status: completedUnits >= totalUnits ? 'completed' : 'active',
    targetDailyUnits: Math.max(1, input.targetDailyUnits ?? (input.unitLabel === 'page' ? 10 : 1)),
    lastStudiedAt: completedUnits > 0 ? nowIso : null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await db.learningItems.put(item);
  await enqueueCloudSync('learning_items', item, 'upsert');
  return item;
}

export async function logLearningProgress(input: {
  learningItemId: string;
  unitsCompleted: number;
  reflectionNote?: string;
  logDate?: string;
}): Promise<{ item: LearningItem; log: LearningLog } | null> {
  await ensureWorshipV2Ready();
  const existing = await db.learningItems.get(input.learningItemId);
  if (!existing) return null;

  const nowIso = new Date().toISOString();
  const todayStr = input.logDate ?? getLocalDateString();
  const units = Math.max(1, input.unitsCompleted);
  const nextCompleted = Math.min(existing.totalUnits, existing.completedUnits + units);

  const updatedItem: LearningItem = {
    ...existing,
    completedUnits: nextCompleted,
    status: nextCompleted >= existing.totalUnits ? 'completed' : existing.status,
    lastStudiedAt: nowIso,
    updatedAt: nowIso,
  };

  const log: LearningLog = {
    id: `llog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    learningItemId: existing.id,
    logDate: todayStr,
    unitsCompleted: units,
    reflectionNote: input.reflectionNote?.trim() || null,
    loggedAt: nowIso,
  };

  await db.transaction('rw', [db.learningItems, db.learningLogs], async () => {
    await db.learningItems.put(updatedItem);
    await db.learningLogs.put(log);
  });

  await enqueueCloudSync('learning_items', updatedItem, 'upsert');
  await enqueueCloudSync('learning_logs', log, 'upsert');

  return { item: updatedItem, log };
}

export async function deleteLearningItem(id: string): Promise<void> {
  const existing = await db.learningItems.get(id);
  if (!existing) return;
  const logs = await db.learningLogs.where('learningItemId').equals(id).toArray();

  await db.transaction('rw', [db.learningItems, db.learningLogs], async () => {
    await db.learningItems.delete(id);
    if (logs.length > 0) {
      await db.learningLogs.bulkDelete(logs.map((l) => l.id));
    }
  });

  await enqueueCloudSync('learning_items', existing, 'delete');
  for (const log of logs) {
    await enqueueCloudSync('learning_logs', log, 'delete');
  }
}
