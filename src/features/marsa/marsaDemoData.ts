import { db } from '../../db/database';
import { workspaceStorage } from '../../db/workspaceScope';
import { addDaysToLocalDate, getLocalDateString } from '../../utils/dateUtils';
import {
  createEmptyMarsaPreferences,
  type MarsaGoodDayLetter,
  type MarsaPreferences,
  type MarsaRestSession,
  type MarsaVaultItem,
} from './marsaModel';

export const MARSA_DEMO_OPT_OUT_KEY = 'lifeos_marsa_demo_cleared_v1';
const DEMO_PREFIX = 'marsa_demo_';

export async function seedMarsaDemoData(todayStr: string = getLocalDateString()): Promise<void> {
  const nowIso = new Date().toISOString();

  const preferences: MarsaPreferences = {
    id: 'default',
    soundEnabled: false,
    lastDoor: null,
    whyIStarted: 'علشان أبني حياة هادية ومتوازنة أعيشها بحضور، مش بس أجري فيها ورا قايمة مهام.',
    isDemoMode: true,
    updatedAt: nowIso,
  };

  const vaultItems: MarsaVaultItem[] = [
    // Adventure & Hope
    {
      id: `${DEMO_PREFIX}v_walter_mitty`,
      title: 'The Secret Life of Walter Mitty',
      kind: 'movie',
      context: 'solo',
      mood: 'adventure_hope',
      duration: 'session',
      status: 'ready',
      note: 'أول ما الدنيا تضيق، الفيلم ده بيفكّرني إن البداية الحلوة لسه قدام.',
      createdAt: addDaysToLocalDate(todayStr, -14) + 'T20:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${DEMO_PREFIX}v_frieren`,
      title: 'Frieren: Beyond Journey’s End',
      kind: 'anime',
      context: 'solo',
      mood: 'calm_cozy',
      duration: 'short',
      status: 'ready',
      note: 'حلقة واحدة هادية قبل النوم، إيقاعه يريح الأعصاب.',
      createdAt: addDaysToLocalDate(todayStr, -11) + 'T21:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${DEMO_PREFIX}v_ted_lasso`,
      title: 'Ted Lasso',
      kind: 'series',
      context: 'couple',
      mood: 'laugh_unplug',
      duration: 'short',
      status: 'ready',
      note: 'سهرة دافية وخفيفة مع بعض من غير توتر.',
      createdAt: addDaysToLocalDate(todayStr, -9) + 'T21:30:00.000Z',
      updatedAt: nowIso,
    },
    // Couple cozy night
    {
      id: `${DEMO_PREFIX}v_about_time`,
      title: 'About Time',
      kind: 'movie',
      context: 'couple',
      mood: 'calm_cozy',
      duration: 'session',
      status: 'ready',
      note: 'سهرة هادية مع شاي بالنعناع… بيفكّرنا بتفاصيل اليوم العادي.',
      createdAt: addDaysToLocalDate(todayStr, -7) + 'T22:00:00.000Z',
      updatedAt: nowIso,
    },
    // Friends games
    {
      id: `${DEMO_PREFIX}v_it_takes_two`,
      title: 'It Takes Two',
      kind: 'game',
      context: 'couple',
      mood: 'play_challenge',
      duration: 'open',
      status: 'ready',
      note: 'لعب تعاوني وضحك وتفاهم بعيد عن ضغط اليوم.',
      createdAt: addDaysToLocalDate(todayStr, -6) + 'T19:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${DEMO_PREFIX}v_fc_friends`,
      title: 'ماتش ودي / Rocket League مع الصحاب',
      kind: 'game',
      context: 'friends',
      mood: 'laugh_unplug',
      duration: 'open',
      status: 'ready',
      note: 'ساعة ضحك وفصلان تام عن الشغل.',
      createdAt: addDaysToLocalDate(todayStr, -5) + 'T20:30:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${DEMO_PREFIX}v_short_essay`,
      title: 'جولة تصوير هادية في أيسلندا (فيديو قصير)',
      kind: 'video',
      context: 'solo',
      mood: 'calm_cozy',
      duration: 'short',
      status: 'ready',
      note: 'ربع ساعة مناظر طبيعية وموسيقى خفيفة.',
      createdAt: addDaysToLocalDate(todayStr, -4) + 'T18:00:00.000Z',
      updatedAt: nowIso,
    },
    // Inbox («سمعت عنه»)
    {
      id: `${DEMO_PREFIX}v_inbox_1`,
      title: 'Perfect Days',
      kind: 'movie',
      context: 'solo',
      mood: 'calm_cozy',
      duration: 'session',
      status: 'inbox',
      note: 'صديق رشّحه كفيلم هادي عن الجمال في الروتين البسيط.',
      createdAt: addDaysToLocalDate(todayStr, -3) + 'T17:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${DEMO_PREFIX}v_inbox_2`,
      title: 'Severance',
      kind: 'series',
      context: 'couple',
      mood: 'adventure_hope',
      duration: 'session',
      status: 'inbox',
      note: 'سمعت عنه كتير، نشوفه لما يكون مزاجنا رايق لقصة مشوّقة.',
      createdAt: addDaysToLocalDate(todayStr, -2) + 'T19:30:00.000Z',
      updatedAt: nowIso,
    },
    // Completed with memory stamps
    {
      id: `${DEMO_PREFIX}v_done_soul`,
      title: 'Soul',
      kind: 'movie',
      context: 'couple',
      mood: 'adventure_hope',
      duration: 'session',
      status: 'completed',
      memoryStamp: 'restored_hope',
      note: 'سهرة خلتنا نهدى ونفتكر إن الحياة في اللحظات الصغيرة.',
      completedAt: addDaysToLocalDate(todayStr, -8) + 'T23:00:00.000Z',
      createdAt: addDaysToLocalDate(todayStr, -20) + 'T20:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${DEMO_PREFIX}v_done_ghibli`,
      title: 'My Neighbor Totoro',
      kind: 'anime',
      context: 'solo',
      mood: 'calm_cozy',
      duration: 'session',
      status: 'completed',
      memoryStamp: 'good_night',
      note: 'ليلة رايقة نمت بعدها مرتاح من غير تفكير كتير.',
      completedAt: addDaysToLocalDate(todayStr, -3) + 'T22:30:00.000Z',
      createdAt: addDaysToLocalDate(todayStr, -15) + 'T21:00:00.000Z',
      updatedAt: nowIso,
    },
  ];

  const goodDayLetters: MarsaGoodDayLetter[] = [
    {
      id: `${DEMO_PREFIX}l_1`,
      title: 'لما تحس إنك ما بتتقدمش',
      body: 'اليوم اللي افتكرت فيه إنك متأخر من شهرين؟ النهاردة المشكلة اللي كانت واقفة قدامك بقيت بتحلها وانت هادي. إنت بتتقدم حتى لو الخطوة بطيئة ومش باينة كل يوم.',
      writtenDate: addDaysToLocalDate(todayStr, -24),
      isSealed: true,
      openedAt: null,
      createdAt: addDaysToLocalDate(todayStr, -24) + 'T22:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${DEMO_PREFIX}l_2`,
      title: 'تذكرة من ليلة رايقة',
      body: 'بعد أسبوع شغل تقيل، قعدت في هدوء مع كوباية شاي وحسيت بامتنان بسيط للبيت وللصحة. ده أكتر من كافي يخلّي الليلة دي حلوة — مش لازم كل يوم يبقى إنجاز كبير.',
      writtenDate: addDaysToLocalDate(todayStr, -12),
      isSealed: true,
      openedAt: null,
      createdAt: addDaysToLocalDate(todayStr, -12) + 'T21:15:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${DEMO_PREFIX}l_3`,
      title: 'لو المقارنة تعبتك تاني',
      body: 'افتكر إنك شفت جزء واحد لامع من حياة غيرك، لكنك عايش تفاصيل يومك كله. إنت ليك توقيتك وظروفك، وخطوتك الصغيرة الصادقة أهم من سباق مش بتاعك.',
      writtenDate: addDaysToLocalDate(todayStr, -5),
      isSealed: true,
      openedAt: null,
      createdAt: addDaysToLocalDate(todayStr, -5) + 'T20:45:00.000Z',
      updatedAt: nowIso,
    },
  ];

  const restStarted = `${addDaysToLocalDate(todayStr, -2)}T21:00:00.000Z`;
  const restEnded = `${addDaysToLocalDate(todayStr, -2)}T21:20:00.000Z`;
  const restSessions: MarsaRestSession[] = [
    {
      id: `${DEMO_PREFIX}rs_1`,
      durationMinutes: 20,
      startedAt: restStarted,
      plannedEndAt: restEnded,
      endedAt: restEnded,
      status: 'completed',
      note: 'رخصة راحة قصيرة بعد يوم طويل.',
      createdAt: restStarted,
      updatedAt: nowIso,
    },
  ];

  await db.transaction(
    'rw',
    [db.marsaPreferences, db.marsaVaultItems, db.marsaGoodDayLetters, db.marsaRestSessions],
    async () => {
      await db.marsaPreferences.clear();
      await db.marsaVaultItems.clear();
      await db.marsaGoodDayLetters.clear();
      await db.marsaRestSessions.clear();

      await db.marsaPreferences.put(preferences);
      await db.marsaVaultItems.bulkPut(vaultItems);
      await db.marsaGoodDayLetters.bulkPut(goodDayLetters);
      await db.marsaRestSessions.bulkPut(restSessions);
    }
  );

  try {
    workspaceStorage.removeItem(MARSA_DEMO_OPT_OUT_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function clearAllMarsaData(): Promise<void> {
  const emptyPrefs = createEmptyMarsaPreferences();
  await db.transaction(
    'rw',
    [db.marsaPreferences, db.marsaVaultItems, db.marsaGoodDayLetters, db.marsaRestSessions],
    async () => {
      await db.marsaPreferences.clear();
      await db.marsaVaultItems.clear();
      await db.marsaGoodDayLetters.clear();
      await db.marsaRestSessions.clear();
      await db.marsaPreferences.put(emptyPrefs);
    }
  );
  try {
    workspaceStorage.setItem(MARSA_DEMO_OPT_OUT_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

export async function ensureMarsaInitialized(todayStr: string = getLocalDateString()): Promise<void> {
  const existing = await db.marsaPreferences.get('default');
  let optedOut = false;
  try {
    optedOut = workspaceStorage.getItem(MARSA_DEMO_OPT_OUT_KEY) === '1';
  } catch {
    optedOut = false;
  }
  if (!existing) {
    if (!optedOut) {
      await seedMarsaDemoData(todayStr);
    } else {
      await db.marsaPreferences.put(createEmptyMarsaPreferences());
    }
    return;
  }
  if (!existing.isDemoMode && !optedOut) {
    const [vaultCount, letterCount] = await Promise.all([
      db.marsaVaultItems.count(),
      db.marsaGoodDayLetters.count(),
    ]);
    if (vaultCount === 0 && letterCount === 0) {
      await seedMarsaDemoData(todayStr);
    }
  }
}
