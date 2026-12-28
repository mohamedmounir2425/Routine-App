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
export const MARSA_DEMO_PREFIX = 'marsa_demo_';

const isDemoId = (id: string) => id.startsWith(MARSA_DEMO_PREFIX);

export async function seedMarsaDemoData(todayStr: string = getLocalDateString()): Promise<void> {
  const nowIso = new Date().toISOString();
  const existingPrefs = await db.marsaPreferences.get('default');

  const preferences: MarsaPreferences = {
    id: 'default',
    soundEnabled: existingPrefs?.soundEnabled ?? false,
    lastDoor: existingPrefs?.lastDoor ?? null,
    whyIStarted:
      existingPrefs?.whyIStarted && !existingPrefs.isDemoMode
        ? existingPrefs.whyIStarted
        : 'علشان أبني حياة هادية ومتوازنة أعيشها بحضور، مش بس أجري فيها ورا قايمة مهام.',
    returnStepTitle: existingPrefs?.returnStepTitle ?? null,
    lastConsciousDeferDate: existingPrefs?.lastConsciousDeferDate ?? null,
    isDemoMode: true,
    updatedAt: nowIso,
  };

  // READY — 15 rich tickets covering every kind, context, mood, and duration intersection
  const vaultItems: MarsaVaultItem[] = [
    {
      id: `${MARSA_DEMO_PREFIX}v_walter_mitty`,
      title: 'The Secret Life of Walter Mitty',
      kind: 'movie',
      context: 'solo',
      mood: 'adventure_hope',
      duration: 'session',
      status: 'ready',
      note: 'أول ما الدنيا تضيق، الفيلم ده بيفكّرني إن البداية الحلوة لسه قدام.',
      createdAt: addDaysToLocalDate(todayStr, -24) + 'T20:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}v_good_will_hunting`,
      title: 'Good Will Hunting',
      kind: 'movie',
      context: 'solo',
      mood: 'adventure_hope',
      duration: 'session',
      status: 'ready',
      note: 'دفء إنساني هادي بيفكّرك إنك تستاهل فرصة تانية مع نفسك.',
      createdAt: addDaysToLocalDate(todayStr, -22) + 'T21:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}v_pirates`,
      title: 'Pirates of the Caribbean',
      kind: 'movie',
      context: 'friends',
      mood: 'adventure_hope',
      duration: 'session',
      status: 'ready',
      note: 'مغامرة بحر ومزيكا بتخرجك من دماغك وتغيّر جو الليلة.',
      createdAt: addDaysToLocalDate(todayStr, -20) + 'T20:30:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}v_wilderpeople`,
      title: 'Hunt for the Wilderpeople',
      kind: 'movie',
      context: 'couple',
      mood: 'laugh_unplug',
      duration: 'session',
      status: 'ready',
      note: 'كوميديا خفيفة وطبيعة خضرا تخلّي القلب يبتسم من غير دوشة.',
      createdAt: addDaysToLocalDate(todayStr, -19) + 'T19:30:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}v_hamam`,
      title: 'همام في أمستردام',
      kind: 'movie',
      context: 'friends',
      mood: 'laugh_unplug',
      duration: 'session',
      status: 'ready',
      note: 'ضحك صافي من القلب ونَفَس نوستالجيا يغسل تعب الأسبوع.',
      createdAt: addDaysToLocalDate(todayStr, -18) + 'T21:15:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}v_army_of_thieves`,
      title: 'Army of Thieves',
      kind: 'movie',
      context: 'friends',
      mood: 'play_challenge',
      duration: 'session',
      status: 'ready',
      note: 'سهرة سريعة وممتعة من غير ثِقَل نفسي ولا تفكير كتير.',
      createdAt: addDaysToLocalDate(todayStr, -17) + 'T22:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}v_soul`,
      title: 'Soul',
      kind: 'movie',
      context: 'solo',
      mood: 'calm_cozy',
      duration: 'session',
      status: 'ready',
      note: 'بيفكّرك بهدوء إن قيمة اليوم في اللحظات الصغيرة اللي بنعدّيها.',
      createdAt: addDaysToLocalDate(todayStr, -16) + 'T20:45:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}v_about_time`,
      title: 'About Time',
      kind: 'movie',
      context: 'couple',
      mood: 'calm_cozy',
      duration: 'session',
      status: 'ready',
      note: 'سهرة دافية مع شاي بالنعناع… بترجّعك تحب تفاصيل اليوم العادي.',
      createdAt: addDaysToLocalDate(todayStr, -14) + 'T21:30:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}v_before_sunrise`,
      title: 'Before Sunrise',
      kind: 'movie',
      context: 'couple',
      mood: 'calm_cozy',
      duration: 'session',
      status: 'ready',
      note: 'كلام هادي ومشي بالليل يهدّي إيقاع الدماغ بعد يوم زحمة.',
      createdAt: addDaysToLocalDate(todayStr, -13) + 'T22:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}v_znmd`,
      title: 'Zindagi Na Milegi Dobara',
      kind: 'movie',
      context: 'friends',
      mood: 'adventure_hope',
      duration: 'session',
      status: 'ready',
      note: 'سفر وصحبة وأمل — بيفكّرك إنك تسيب الخوف شوية وتتنفّس.',
      createdAt: addDaysToLocalDate(todayStr, -12) + 'T20:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}v_one_piece`,
      title: 'One Piece — حلقات مختارة',
      kind: 'anime',
      context: 'solo',
      mood: 'adventure_hope',
      duration: 'short',
      status: 'ready',
      note: 'حلقة واحدة أو اتنين يشحنوك حلم وونس من غير ما تحس بوقت.',
      createdAt: addDaysToLocalDate(todayStr, -11) + 'T19:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}v_see`,
      title: 'See',
      kind: 'series',
      context: 'solo',
      mood: 'play_challenge',
      duration: 'session',
      status: 'ready',
      note: 'عالم غريب ومشوّق يفصلك تماماً عن روتين اليوم.',
      createdAt: addDaysToLocalDate(todayStr, -10) + 'T21:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}v_pubg`,
      title: 'PUBG Mobile — جولة إرانغل',
      kind: 'game',
      context: 'friends',
      mood: 'play_challenge',
      duration: 'open',
      status: 'ready',
      note: 'ضحك وتكتيك مع الصحاب يخلي دماغك تنسى إيميلات الشغل.',
      createdAt: addDaysToLocalDate(todayStr, -8) + 'T22:30:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}v_it_takes_two`,
      title: 'It Takes Two',
      kind: 'game',
      context: 'couple',
      mood: 'play_challenge',
      duration: 'open',
      status: 'ready',
      note: 'لعب تعاوني وضحك وتفاهم بعيد عن ضغط اليوم.',
      createdAt: addDaysToLocalDate(todayStr, -7) + 'T19:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}v_swiss_train`,
      title: 'جولة قطار هادية في سويسرا',
      kind: 'video',
      context: 'solo',
      mood: 'calm_cozy',
      duration: 'short',
      status: 'ready',
      note: 'ربع ساعة شباك قطار ومناظر خضرا تريح العين قبل النوم.',
      createdAt: addDaysToLocalDate(todayStr, -6) + 'T18:15:00.000Z',
      updatedAt: nowIso,
    },

    // INBOX («سمعت عنه» — 5 uncategorized recommendations)
    {
      id: `${MARSA_DEMO_PREFIX}v_inbox_perfect_days`,
      title: 'Perfect Days',
      kind: 'movie',
      context: 'solo',
      mood: 'calm_cozy',
      duration: 'session',
      status: 'inbox',
      note: 'صديق رشّحه كفيلم هادي عن الجمال في الروتين البسيط.',
      createdAt: addDaysToLocalDate(todayStr, -5) + 'T17:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}v_inbox_severance`,
      title: 'Severance',
      kind: 'series',
      context: 'couple',
      mood: 'play_challenge',
      duration: 'session',
      status: 'inbox',
      note: 'سمعت عنه كتير… نبدأه في ليلة مزاجها رايق لقصة مشوّقة.',
      createdAt: addDaysToLocalDate(todayStr, -4) + 'T19:30:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}v_inbox_frieren`,
      title: 'Frieren: Beyond Journey’s End',
      kind: 'anime',
      context: 'solo',
      mood: 'calm_cozy',
      duration: 'short',
      status: 'inbox',
      note: 'إيقاع شاعري هادي، ممتاز لحلقة واحدة بالليل.',
      createdAt: addDaysToLocalDate(todayStr, -3) + 'T21:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}v_inbox_asal_eswed`,
      title: 'عسل إسود',
      kind: 'movie',
      context: 'couple',
      mood: 'laugh_unplug',
      duration: 'session',
      status: 'inbox',
      note: 'سهرة مصرية دافية مليانة ابتسامات خفيفة.',
      createdAt: addDaysToLocalDate(todayStr, -2) + 'T20:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}v_inbox_stardew`,
      title: 'Stardew Valley',
      kind: 'game',
      context: 'solo',
      mood: 'calm_cozy',
      duration: 'open',
      status: 'inbox',
      note: 'مزرعة هادية ومزيكا لطيفة من غير أي استعجال.',
      createdAt: addDaysToLocalDate(todayStr, -1) + 'T18:30:00.000Z',
      updatedAt: nowIso,
    },

    // COMPLETED («رف الذكريات» — 6 stamped tickets: 2 of each seal)
    {
      id: `${MARSA_DEMO_PREFIX}v_done_totoro`,
      title: 'My Neighbor Totoro',
      kind: 'anime',
      context: 'solo',
      mood: 'calm_cozy',
      duration: 'session',
      status: 'completed',
      memoryStamp: 'good_night',
      note: 'ليلة رايقة نمت بعدها مرتاح من غير تفكير كتير.',
      completedAt: addDaysToLocalDate(todayStr, -2) + 'T22:30:00.000Z',
      createdAt: addDaysToLocalDate(todayStr, -25) + 'T21:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}v_done_intern`,
      title: 'The Intern',
      kind: 'movie',
      context: 'couple',
      mood: 'calm_cozy',
      duration: 'session',
      status: 'completed',
      memoryStamp: 'good_night',
      note: 'أجواء مطمئنة وضحكات هادية مع كوباية شاي.',
      completedAt: addDaysToLocalDate(todayStr, -5) + 'T22:15:00.000Z',
      createdAt: addDaysToLocalDate(todayStr, -26) + 'T20:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}v_done_ted_lasso`,
      title: 'Ted Lasso — موسم ١',
      kind: 'series',
      context: 'couple',
      mood: 'laugh_unplug',
      duration: 'short',
      status: 'completed',
      memoryStamp: 'recharged',
      note: 'رجّعلنا روح اللطف والضحك بعد أسبوع مضغوط.',
      completedAt: addDaysToLocalDate(todayStr, -8) + 'T21:45:00.000Z',
      createdAt: addDaysToLocalDate(todayStr, -28) + 'T20:30:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}v_done_fifa`,
      title: 'سهرة فيفا وضحك مع الصحاب',
      kind: 'game',
      context: 'friends',
      mood: 'play_challenge',
      duration: 'open',
      status: 'completed',
      memoryStamp: 'recharged',
      note: 'ساعتين فصلان كاملين رجعت بعدهم خفيف.',
      completedAt: addDaysToLocalDate(todayStr, -11) + 'T23:10:00.000Z',
      createdAt: addDaysToLocalDate(todayStr, -30) + 'T21:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}v_done_chef`,
      title: 'Chef',
      kind: 'movie',
      context: 'solo',
      mood: 'adventure_hope',
      duration: 'session',
      status: 'completed',
      memoryStamp: 'restored_hope',
      note: 'فكّرني بحب الشغل البسيط لما يتعمل من غير استعجال.',
      completedAt: addDaysToLocalDate(todayStr, -15) + 'T22:00:00.000Z',
      createdAt: addDaysToLocalDate(todayStr, -32) + 'T20:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}v_done_pursuit`,
      title: 'The Pursuit of Happyness',
      kind: 'movie',
      context: 'solo',
      mood: 'adventure_hope',
      duration: 'session',
      status: 'completed',
      memoryStamp: 'restored_hope',
      note: 'خطوة واحدة في وقتها… حتى لو الطريق كان تقيل.',
      completedAt: addDaysToLocalDate(todayStr, -19) + 'T23:00:00.000Z',
      createdAt: addDaysToLocalDate(todayStr, -35) + 'T20:00:00.000Z',
      updatedAt: nowIso,
    },
  ];

  // 6 sealed, warm, honest Good-Day Letters
  const goodDayLetters: MarsaGoodDayLetter[] = [
    {
      id: `${MARSA_DEMO_PREFIX}l_work`,
      title: 'موقف الشغل اللي عدّى',
      body: 'فاكر الضغط بتاع الأسبوع اللي كنت متأكد إنه مش هيخلص؟ عدّى، وسلمت الشغل بهدوء، واليوم التاني كان أخف بكتير. دماغك أحياناً بتكبّر الحجم وقت التعب بس.',
      writtenDate: addDaysToLocalDate(todayStr, -26),
      isSealed: true,
      openedAt: null,
      createdAt: addDaysToLocalDate(todayStr, -26) + 'T22:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}l_gathering`,
      title: 'تذكرة من لمة حلوة',
      body: 'الضحك البسيط في البيت مع كوباية شاي من غير تخطيط ولا موبايل — ده لوحده يوزن أسبوع كامل. افتكر إنك عايش علشان اللحظات دي مش بس علشان القوايم.',
      writtenDate: addDaysToLocalDate(todayStr, -18),
      isSealed: true,
      openedAt: null,
      createdAt: addDaysToLocalDate(todayStr, -18) + 'T21:15:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}l_study`,
      title: 'خطوة مذاكرة صغيرة',
      body: 'اليوم ده قعدت ١٥ دقيقة بس افتكرت فيها إني ببدأ من الصفر. لكن الـ ١٥ دقيقة دي كسرت الجمود وفتحت الباب للأسبوع كله. الخطوة الصغيرة فعلاً بتفرق.',
      writtenDate: addDaysToLocalDate(todayStr, -13),
      isSealed: true,
      openedAt: null,
      createdAt: addDaysToLocalDate(todayStr, -13) + 'T20:10:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}l_finance`,
      title: 'التزام مالي ظبط بهدوء',
      body: 'لما قفلت فواتير الشهر وصرفت نظر عن حاجة ما كانتش وقتها، حسيت براحة خفيفة كده جوه صدري. الأمان مش أرقام كبيرة فجأة — هو قرارات هادية متراكمة.',
      writtenDate: addDaysToLocalDate(todayStr, -9),
      isSealed: true,
      openedAt: null,
      createdAt: addDaysToLocalDate(todayStr, -9) + 'T19:40:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}l_calm_day`,
      title: 'يوم رايق من غير سبب',
      body: 'النهاردة ما حصلش فيه إنجاز خارق، بس نمت كويس ومشيت شوية وشفت السما وقت الغروب. اليوم العادي الهادي نعمة كبيرة لما بنبطّل نطارده.',
      writtenDate: addDaysToLocalDate(todayStr, -5),
      isSealed: true,
      openedAt: null,
      createdAt: addDaysToLocalDate(todayStr, -5) + 'T18:50:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}l_peace`,
      title: 'لو المقارنة تعبتك تاني',
      body: 'إنت بتشوف لقطة مختارة من يوم غيرك، لكنك عايش تفاصيل يومك كله. ليك توقيتك ورزقك وطاقتك، ومش مطلوب تسبق حد علشان تبقى ماشي صح.',
      writtenDate: addDaysToLocalDate(todayStr, -2),
      isSealed: true,
      openedAt: null,
      createdAt: addDaysToLocalDate(todayStr, -2) + 'T20:45:00.000Z',
      updatedAt: nowIso,
    },
  ];

  // 2 completed historical rest sessions
  const rest1Start = `${addDaysToLocalDate(todayStr, -6)}T21:00:00.000Z`;
  const rest1End = `${addDaysToLocalDate(todayStr, -6)}T21:20:00.000Z`;
  const rest2Start = `${addDaysToLocalDate(todayStr, -2)}T22:00:00.000Z`;
  const rest2End = `${addDaysToLocalDate(todayStr, -2)}T22:45:00.000Z`;
  const restSessions: MarsaRestSession[] = [
    {
      id: `${MARSA_DEMO_PREFIX}rs_1`,
      durationMinutes: 20,
      startedAt: rest1Start,
      plannedEndAt: rest1End,
      endedAt: rest1End,
      status: 'completed',
      note: 'رخصة راحة قصيرة بعد يوم طويل.',
      createdAt: rest1Start,
      updatedAt: nowIso,
    },
    {
      id: `${MARSA_DEMO_PREFIX}rs_2`,
      durationMinutes: 45,
      startedAt: rest2Start,
      plannedEndAt: rest2End,
      endedAt: rest2End,
      status: 'completed',
      vaultItemId: `${MARSA_DEMO_PREFIX}v_done_totoro`,
      vaultItemTitle: 'My Neighbor Totoro',
      note: 'سهرة هادية قبل النوم.',
      createdAt: rest2Start,
      updatedAt: nowIso,
    },
  ];

  // Preserve non-demo user-created items when resetting demo data
  await db.transaction(
    'rw',
    [db.marsaPreferences, db.marsaVaultItems, db.marsaGoodDayLetters, db.marsaRestSessions],
    async () => {
      const [existingVault, existingLetters, existingSessions] = await Promise.all([
        db.marsaVaultItems.toArray(),
        db.marsaGoodDayLetters.toArray(),
        db.marsaRestSessions.toArray(),
      ]);

      await db.marsaVaultItems.bulkDelete(existingVault.filter((i) => isDemoId(i.id)).map((i) => i.id));
      await db.marsaGoodDayLetters.bulkDelete(existingLetters.filter((l) => isDemoId(l.id)).map((l) => l.id));
      await db.marsaRestSessions.bulkDelete(existingSessions.filter((s) => isDemoId(s.id)).map((s) => s.id));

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
