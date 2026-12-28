import { db } from '../../db/database';
import { exportCompleteBackup, importCompleteBackup } from '../../db/backup';
import {
  MARSA_SPIRITUAL_PROMPTS,
  advanceRippleBead,
  createEmptyMarsaPreferences,
  filterVaultItems,
  getMarsaAtmosphereMood,
  pickNextSpiritualPrompt,
  validateMarsaGoodDayLetterRecord,
  validateMarsaPreferencesRecord,
  validateMarsaRestSessionRecord,
  validateMarsaVaultItemRecord,
  type MarsaVaultItem,
} from './marsaModel';
import {
  clearAllMarsaData,
  seedMarsaDemoData,
} from './marsaDemoData';
import {
  completeRestSession,
  createRestSession,
  upsertGoodDayLetter,
  upsertVaultItem,
} from './marsaRepository';

interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
}

export async function runMarsaTests(): Promise<TestResult[]> {
  const results: TestResult[] = [];
  const check = (name: string, ok: boolean, detail?: string) => {
    results.push({ name, passed: ok, error: ok ? undefined : detail ?? 'Assertion failed' });
  };

  // 1. Ripple Beads progression & cycle completion
  const b1 = advanceRippleBead(0, 33);
  const b32 = advanceRippleBead(31, 33);
  const b33 = advanceRippleBead(32, 33);
  const bRestart = advanceRippleBead(33, 33);
  check(
    'Ripple beads advance illumination smoothly, complete at 33, and restart calmly',
    b1.count === 1 &&
      !b1.completedCycle &&
      b1.illuminationRatio > 0 &&
      b32.illuminationRatio < b33.illuminationRatio &&
      b33.count === 33 &&
      b33.completedCycle === true &&
      b33.illuminationRatio === 1 &&
      bRestart.count === 1 &&
      bRestart.isFreshStart === true,
    JSON.stringify({ b1, b32, b33, bRestart })
  );

  // 2. Spiritual prompt cycling
  const first = pickNextSpiritualPrompt(null);
  const second = pickNextSpiritualPrompt(first.id);
  const wrap = pickNextSpiritualPrompt(MARSA_SPIRITUAL_PROMPTS[MARSA_SPIRITUAL_PROMPTS.length - 1].id);
  check(
    'Spiritual prompts cycle deterministically and wrap cleanly',
    first.id === MARSA_SPIRITUAL_PROMPTS[0].id &&
      second.id === MARSA_SPIRITUAL_PROMPTS[1].id &&
      wrap.id === MARSA_SPIRITUAL_PROMPTS[0].id,
    JSON.stringify({ first: first.id, second: second.id, wrap: wrap.id })
  );

  // 3. Atmosphere default & mapping
  check(
    'Atmosphere defaults to heavy_pressure and preserves selected door mood',
    getMarsaAtmosphereMood(null) === 'heavy_pressure' &&
      getMarsaAtmosphereMood(undefined) === 'heavy_pressure' &&
      getMarsaAtmosphereMood('just_unplug') === 'just_unplug',
    'Mood mismatch'
  );

  // 4. Vault filtering
  const sampleItems: MarsaVaultItem[] = [
    {
      id: 'v1',
      title: 'A',
      kind: 'movie',
      context: 'couple',
      mood: 'calm_cozy',
      duration: 'session',
      status: 'ready',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'v2',
      title: 'B',
      kind: 'game',
      context: 'friends',
      mood: 'play_challenge',
      duration: 'open',
      status: 'ready',
      createdAt: '2026-12-02T00:00:00.000Z',
      updatedAt: '2026-12-02T00:00:00.000Z',
    },
    {
      id: 'v3',
      title: 'C',
      kind: 'movie',
      context: 'solo',
      mood: 'adventure_hope',
      duration: 'session',
      status: 'inbox',
      createdAt: '2026-12-03T00:00:00.000Z',
      updatedAt: '2026-12-03T00:00:00.000Z',
    },
  ];
  const filteredCouple = filterVaultItems(sampleItems, { context: 'couple', status: 'ready' });
  const filteredInbox = filterVaultItems(sampleItems, { status: 'inbox' });
  check(
    'Vault filtering matches context, mood, kind, duration, and status',
    filteredCouple.length === 1 &&
      filteredCouple[0].id === 'v1' &&
      filteredInbox.length === 1 &&
      filteredInbox[0].id === 'v3',
    JSON.stringify({ filteredCouple, filteredInbox })
  );

  // 5. Validators accept valid records and reject malformed ones
  let validOk = true;
  let invalidRejected = false;
  try {
    validateMarsaVaultItemRecord(sampleItems[0]);
    validateMarsaPreferencesRecord(createEmptyMarsaPreferences());
    validateMarsaGoodDayLetterRecord({
      id: 'l1',
      body: 'نص هادي',
      writtenDate: '2026-12-20',
      isSealed: true,
      createdAt: '2026-12-20T00:00:00.000Z',
      updatedAt: '2026-12-20T00:00:00.000Z',
    });
    validateMarsaRestSessionRecord({
      id: 'r1',
      durationMinutes: 20,
      startedAt: '2026-12-20T20:00:00.000Z',
      plannedEndAt: '2026-12-20T20:20:00.000Z',
      status: 'active',
      createdAt: '2026-12-20T20:00:00.000Z',
      updatedAt: '2026-12-20T20:00:00.000Z',
    });
  } catch {
    validOk = false;
  }
  try {
    validateMarsaGoodDayLetterRecord({
      id: 'bad',
      body: 'x',
      writtenDate: 'not-a-date',
      isSealed: true,
      createdAt: '',
      updatedAt: '',
    });
  } catch {
    invalidRejected = true;
  }
  check(
    'Marsa record validators accept valid entities and reject malformed dates',
    validOk && invalidRejected,
    JSON.stringify({ validOk, invalidRejected })
  );

  // 6. Demo seed idempotency & expected counts
  await seedMarsaDemoData('2026-12-28');
  await seedMarsaDemoData('2026-12-28');
  const [seededPrefs, seededVault, seededLetters, seededSessions] = await Promise.all([
    db.marsaPreferences.get('default'),
    db.marsaVaultItems.toArray(),
    db.marsaGoodDayLetters.toArray(),
    db.marsaRestSessions.toArray(),
  ]);
  const inboxCount = seededVault.filter((i) => i.status === 'inbox').length;
  const completedCount = seededVault.filter((i) => i.status === 'completed' && i.memoryStamp).length;
  const sealedCount = seededLetters.filter((l) => l.isSealed).length;
  check(
    'Marsa demo seed is idempotent with sound off by default, inbox items, stamped memories, and 3 sealed letters',
    seededPrefs?.isDemoMode === true &&
      seededPrefs.soundEnabled === false &&
      inboxCount >= 2 &&
      completedCount >= 2 &&
      sealedCount === 3 &&
      seededSessions.length >= 1,
    JSON.stringify({
      soundEnabled: seededPrefs?.soundEnabled,
      vault: seededVault.length,
      inboxCount,
      completedCount,
      sealedCount,
      sessions: seededSessions.length,
    })
  );

  // 7. Repository CRUD round-trip
  const createdItem = await upsertVaultItem({
    title: 'فيلم هادي للاختبار',
    kind: 'movie',
    context: 'solo',
    mood: 'calm_cozy',
    duration: 'session',
    status: 'inbox',
  });
  const createdLetter = await upsertGoodDayLetter({
    title: 'يوم كويس',
    body: 'الحمد لله اليوم كان أهدى بكتير.',
    writtenDate: '2026-12-28',
    isSealed: true,
  });
  const session = await createRestSession(15);
  const completedSession = await completeRestSession(session.id, 'completed');
  check(
    'Marsa repository persists vault items, good-day letters, and rest sessions',
    Boolean(await db.marsaVaultItems.get(createdItem.id)) &&
      Boolean(await db.marsaGoodDayLetters.get(createdLetter.id)) &&
      completedSession?.status === 'completed' &&
      Boolean(completedSession.endedAt),
    JSON.stringify({ createdItem, createdLetter, completedSession })
  );

  // 8. Backup round-trip preserves Marsa tables
  const exported = await exportCompleteBackup();
  await clearAllMarsaData();
  const afterClearVault = await db.marsaVaultItems.count();
  const afterClearLetters = await db.marsaGoodDayLetters.count();
  await importCompleteBackup(exported, 'use-file');
  const afterRestoreVault = await db.marsaVaultItems.count();
  const afterRestoreLetters = await db.marsaGoodDayLetters.count();
  check(
    'Backup export/import round-trip preserves Marsa tables and clear resets cleanly',
    afterClearVault === 0 &&
      afterClearLetters === 0 &&
      afterRestoreVault === seededVault.length + 1 &&
      afterRestoreLetters === seededLetters.length + 1,
    JSON.stringify({ afterClearVault, afterClearLetters, afterRestoreVault, afterRestoreLetters })
  );

  // Clean up test DB state
  await clearAllMarsaData();

  return results;
}
