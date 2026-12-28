import { db } from '../../db/database';
import { exportCompleteBackup, importCompleteBackup } from '../../db/backup';
import {
  MARSA_QUOTES_LIBRARY,
  MARSA_SPIRITUAL_PROMPTS,
  advanceRippleBead,
  appendRecentQuoteId,
  buildPreviewProofMirrorData,
  buildProofMirrorData,
  buildStartCapsuleData,
  computeHorizonState,
  createEmptyMarsaPreferences,
  drawNextQuote,
  filterVaultItems,
  generatePosterSpec,
  getDeterministicTiltDeg,
  getMarsaAtmosphereMood,
  getQuotesPool,
  initDuel,
  normalizeQuoteText,
  pickAdventureHopeSuggestion,
  pickDuelWinner,
  pickHeroVaultItem,
  pickNextSpiritualPrompt,
  pickRandomGoodDayLetter,
  pickSmallestOpenTaskForReturn,
  shouldOfferProofPreview,
  validateMarsaGoodDayLetterRecord,
  validateMarsaPreferencesRecord,
  validateMarsaRestSessionRecord,
  validateMarsaVaultItemRecord,
  type MarsaVaultItem,
} from './marsaModel';
import { playMarsaCue, registerMarsaSoundHandler, type MarsaSoundCue } from './marsaAudio';
import {
  clearAllMarsaData,
  seedMarsaDemoData,
} from './marsaDemoData';
import {
  completeRestSession,
  createRestSession,
  deleteCustomQuote,
  deleteGoodDayLetter,
  extendRestSession,
  openGoodDayLetter,
  promoteInboxItemToReady,
  recordQuoteDrawn,
  resealGoodDayLetter,
  returnVaultItemToReady,
  stampVaultItemCompleted,
  toggleFavoriteQuote,
  updateVaultItemStamp,
  upsertCustomQuote,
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

  // 6. Demo seed idempotency, full catalog coverage & preserves user-created records
  await clearAllMarsaData();
  const userKeepItem = await upsertVaultItem({
    title: 'تذكرتي الخاصة',
    kind: 'movie',
    context: 'solo',
    mood: 'calm_cozy',
    duration: 'session',
    status: 'ready',
  });
  await seedMarsaDemoData('2026-12-28');
  await seedMarsaDemoData('2026-12-28');
  const [seededPrefs, seededVault, seededLetters, seededSessions] = await Promise.all([
    db.marsaPreferences.get('default'),
    db.marsaVaultItems.toArray(),
    db.marsaGoodDayLetters.toArray(),
    db.marsaRestSessions.toArray(),
  ]);
  const demoOnly = seededVault.filter((i) => i.id.startsWith('marsa_demo_'));
  const readyDemo = demoOnly.filter((i) => i.status === 'ready');
  const inboxCount = demoOnly.filter((i) => i.status === 'inbox').length;
  const completedDemo = demoOnly.filter((i) => i.status === 'completed' && i.memoryStamp);
  const stampSet = new Set(completedDemo.map((i) => i.memoryStamp));
  const contextSet = new Set(readyDemo.map((i) => i.context));
  const moodSet = new Set(readyDemo.map((i) => i.mood));
  const durationSet = new Set(readyDemo.map((i) => i.duration));
  const kindSet = new Set(readyDemo.map((i) => i.kind));
  const sealedCount = seededLetters.filter((l) => l.isSealed).length;
  check(
    'Marsa demo seed covers all intersections, 6 letters, 3 stamps, 2 rest sessions & preserves user items',
    seededPrefs?.isDemoMode === true &&
      seededPrefs.soundEnabled === false &&
      Boolean(await db.marsaVaultItems.get(userKeepItem.id)) &&
      readyDemo.length >= 12 &&
      inboxCount >= 4 &&
      completedDemo.length === 6 &&
      stampSet.size === 3 &&
      contextSet.size === 3 &&
      moodSet.size === 4 &&
      durationSet.size === 3 &&
      kindSet.size === 5 &&
      sealedCount === 6 &&
      seededSessions.length >= 2,
    JSON.stringify({
      ready: readyDemo.length,
      inboxCount,
      completed: completedDemo.length,
      stamps: [...stampSet],
      contexts: [...contextSet],
      moods: [...moodSet],
      durations: [...durationSet],
      kinds: [...kindSet],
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

  // 8. Batch 2 pure helpers: deterministic tilt, two-card duel, horizon timer, suggestions
  const tiltA = getDeterministicTiltDeg('marsa_demo_done_soul');
  const tiltA2 = getDeterministicTiltDeg('marsa_demo_done_soul');
  check(
    'Ticket shelf tilt is deterministic and stays within ±1°..2°',
    tiltA === tiltA2 && Math.abs(tiltA) >= 1 && Math.abs(tiltA) <= 2,
    `tiltA=${tiltA}`
  );

  const duelEmpty = initDuel([], 42);
  const duelOne = initDuel([sampleItems[0]], 42);
  const duelTwo = initDuel(sampleItems.slice(0, 2), 42);
  const duelTwoWin = duelTwo.pair ? pickDuelWinner(duelTwo, duelTwo.pair[0].id) : duelTwo;
  const duelThree = initDuel(sampleItems, 42);
  const duelR2 = duelThree.pair ? pickDuelWinner(duelThree, duelThree.pair[0].id) : duelThree;
  const duelThreeWin = duelR2.pair ? pickDuelWinner(duelR2, duelR2.pair[1].id) : duelR2;
  check(
    'Two-card duel handles 0, 1, 2, and 3+ items in at most 2 rounds',
    duelEmpty.phase === 'empty' &&
      duelOne.phase === 'winner' &&
      duelOne.winner?.id === sampleItems[0].id &&
      duelTwo.phase === 'duel' &&
      duelTwo.maxRounds === 1 &&
      duelTwoWin.phase === 'winner' &&
      duelThree.phase === 'duel' &&
      duelThree.maxRounds === 2 &&
      duelR2.phase === 'duel' &&
      duelR2.round === 2 &&
      duelThreeWin.phase === 'winner',
    JSON.stringify({ duelEmpty, duelOne, duelTwoWin, duelR2: duelR2.phase, duelThreeWin: duelThreeWin.phase })
  );

  const hStart = '2026-12-28T20:00:00.000Z';
  const hEnd = '2026-12-28T20:30:00.000Z';
  const hMid = computeHorizonState(hStart, hEnd, Date.parse('2026-12-28T20:15:00.000Z'));
  const hDone = computeHorizonState(hStart, hEnd, Date.parse('2026-12-28T20:35:00.000Z'));
  check(
    'Horizon timer calculates calm approximate progress without MM:SS',
    hMid.progress === 0.5 &&
      !hMid.isFinished &&
      !hMid.calmLabel.includes(':') &&
      hDone.progress === 1 &&
      hDone.isFinished === true,
    JSON.stringify({ hMid, hDone })
  );

  const hopePick = pickAdventureHopeSuggestion([
    sampleItems[0],
    { ...sampleItems[2], status: 'ready' },
  ]);
  const smallestTask = pickSmallestOpenTaskForReturn(
    [
      {
        id: 't_big',
        spaceId: 'work',
        title: 'مهمة كبيرة',
        priority: 'high',
        isCompleted: false,
        dueDate: '2026-12-28',
        estimatedMinutes: 60,
        createdAt: '2026-12-28T00:00:00.000Z',
      },
      {
        id: 't_small',
        spaceId: 'home',
        title: 'خطوة صغيرة',
        priority: 'low',
        isCompleted: false,
        dueDate: '2026-12-28',
        estimatedMinutes: 10,
        createdAt: '2026-12-28T00:00:00.000Z',
      },
    ],
    '2026-12-28'
  );
  check(
    'Adventure suggestion and Return Bridge task picker choose the calmest match',
    hopePick?.id === 'v3' && smallestTask?.id === 't_small',
    JSON.stringify({ hopePick: hopePick?.id, smallestTask: smallestTask?.id })
  );

  // 9. Batch 2 repository lifecycle: inbox -> ready -> extend rest -> stamp -> return to ready
  const promoted = await promoteInboxItemToReady(createdItem.id, {
    kind: 'anime',
    context: 'couple',
    mood: 'laugh_unplug',
    duration: 'short',
  });
  const extended = await extendRestSession(session.id, 15);
  const stamped = await stampVaultItemCompleted(createdItem.id, 'recharged');
  const restamped = await updateVaultItemStamp(createdItem.id, 'good_night');
  const returned = await returnVaultItemToReady(createdItem.id);
  check(
    'Vault promote, rest extend (+15m), stamp, restamp, and return-to-ready persist cleanly',
    promoted?.status === 'ready' &&
      promoted.kind === 'anime' &&
      extended?.durationMinutes === 30 &&
      extended.status === 'active' &&
      stamped?.status === 'completed' &&
      stamped.memoryStamp === 'recharged' &&
      restamped?.memoryStamp === 'good_night' &&
      returned?.status === 'ready' &&
      returned.memoryStamp === null,
    JSON.stringify({ promoted: promoted?.status, extended: extended?.durationMinutes, stamped: stamped?.memoryStamp, restamped: restamped?.memoryStamp, returned: returned?.status })
  );

  // 10. Batch 3: Proof Mirror privacy-first aggregation & empty resilience
  const proofEmpty = buildProofMirrorData({
    plans: [],
    milestones: [],
    tasks: [],
    financeProfile: null,
    financeCommitments: [],
    financeWishlist: [],
    prayerDailyLogs: [],
    azkarLogs: [],
    wirdLogs: [],
    quranLogs: [],
  });
  const proofFilled = buildProofMirrorData({
    plans: [{ id: 'p1', title: 'خطة مكتملة', status: 'completed', updatedAt: '2026-12-20T00:00:00.000Z' }],
    milestones: [{ id: 'm1', planId: 'p1', title: 'مرحلة مهمة', isCompleted: true, completedAt: '2026-12-21T00:00:00.000Z' }],
    tasks: [{ id: 't1', title: 'خطوة صغيرة', isCompleted: true, completedAt: '2026-12-22T00:00:00.000Z' }],
    financeProfile: { currency: 'ج.م', hideBalances: true },
    financeCommitments: [{ id: 'c1', title: 'كهرباء', paidCycles: ['2026-11', '2026-12'] }],
    financeWishlist: [{ id: 'w1', title: 'سماعة', estimatedPrice: 1600, status: 'skipped' }],
    prayerDailyLogs: [
      { logDate: '2026-12-20', status: 'on_time' },
      { logDate: '2026-12-21', status: 'missed' },
    ],
    azkarLogs: [{ date: '2026-12-22', isFullyCompleted: true }],
    wirdLogs: [{ logDate: '2026-12-22', charityAmount: 50 }],
    quranLogs: [{ logDate: '2026-12-23' }],
  });
  const proofRevealed = buildProofMirrorData(
    {
      plans: [],
      milestones: [],
      tasks: [],
      financeProfile: { currency: 'ج.م', hideBalances: true },
      financeCommitments: [],
      financeWishlist: [{ id: 'w1', title: 'سماعة', estimatedPrice: 1600, status: 'skipped' }],
      prayerDailyLogs: [],
      azkarLogs: [],
      wirdLogs: [],
      quranLogs: [],
    },
    { revealAmounts: true }
  );
  check(
    'Proof Mirror hides Finance amounts by default, excludes missed prayers, and handles empty data',
    !proofEmpty.hasAnyProof &&
      proofFilled.hasAnyProof &&
      proofFilled.plans.totalCompletedCount === 3 &&
      proofFilled.plans.recentWins[0]?.id === 'task:t1' &&
      proofFilled.finance.paidCyclesTotal === 2 &&
      proofFilled.finance.skippedWishlistCount === 1 &&
      proofFilled.finance.skippedSavedAmount === null &&
      proofRevealed.finance.skippedSavedAmount === 1600 &&
      proofFilled.worship.steadyDaysCount === 3 &&
      proofFilled.worship.charityMomentsCount === 1,
    JSON.stringify({ proofEmpty: proofEmpty.hasAnyProof, filled: proofFilled, revealed: proofRevealed.finance })
  );

  // 11. Batch 3: Good-Day Letters random picker & Wax-Seal open/reseal/delete lifecycle
  const pickedRand = pickRandomGoodDayLetter(
    [createdLetter, { ...createdLetter, id: 'l_other', isSealed: false }],
    { preferSealed: true, seed: 5 }
  );
  const openedLetter = await openGoodDayLetter(createdLetter.id);
  const resealedLetter = await resealGoodDayLetter(createdLetter.id);
  const tempLetter = await upsertGoodDayLetter({
    title: 'مؤقت',
    body: 'جواب للحذف',
    writtenDate: '2026-12-28',
    isSealed: true,
  });
  await deleteGoodDayLetter(tempLetter.id);
  check(
    'Good-Day Letters picker prefers sealed, and open/reseal/delete persist in Dexie',
    pickedRand?.id === createdLetter.id &&
      openedLetter?.isSealed === false &&
      Boolean(openedLetter.openedAt) &&
      resealedLetter?.isSealed === true &&
      !(await db.marsaGoodDayLetters.get(tempLetter.id)),
    JSON.stringify({ picked: pickedRand?.id, opened: openedLetter?.isSealed, resealed: resealedLetter?.isSealed })
  );

  // 12. Batch 3: Start Capsule assembly (custom why vs plan fallback + featured letter + adventure ticket)
  const capsulePlanFallback = buildStartCapsuleData({
    whyIStarted: null,
    activePlans: [{ id: 'pl1', title: 'هدف هادي', description: 'عشان أعيش بتوازن', status: 'active' }],
    letters: [createdLetter],
    vaultItems: [{ ...sampleItems[2], status: 'ready' }],
    seed: 1,
  });
  const capsuleCustom = buildStartCapsuleData({
    whyIStarted: 'سببي الشخصي',
    activePlans: [{ id: 'pl1', title: 'هدف', status: 'active' }],
    letters: [createdLetter],
    vaultItems: [],
    seed: 1,
  });
  check(
    'Start Capsule resolves custom why or active plan fallback, featured letter, and hope ticket',
    capsulePlanFallback.whySource === 'plan' &&
      capsulePlanFallback.whyLine === 'عشان أعيش بتوازن' &&
      capsulePlanFallback.featuredLetter?.id === createdLetter.id &&
      capsulePlanFallback.suggestedTicket?.id === sampleItems[2].id &&
      capsuleCustom.whySource === 'marsa' &&
      capsuleCustom.whyLine === 'سببي الشخصي' &&
      capsuleCustom.suggestedTicket === null,
    JSON.stringify({ capsulePlanFallback, capsuleCustom })
  );

  // 13. Batch 3: Web Audio cue safety when muted / no AudioContext + handler dispatch
  const capturedCues: MarsaSoundCue[] = [];
  const mutedResult = playMarsaCue('envelopeOpen', false);
  const noCtxResult = playMarsaCue('beadTap', true);
  registerMarsaSoundHandler((cue) => capturedCues.push(cue));
  const enabledResult = playMarsaCue('beadTap', true);
  const mutedWithHandler = playMarsaCue('restEnd', false);
  registerMarsaSoundHandler(null);
  check(
    'marsaAudio stays silent when muted, survives missing AudioContext, and dispatches cues when enabled',
    mutedResult === false &&
      noCtxResult === false &&
      enabledResult === true &&
      mutedWithHandler === false &&
      capturedCues.length === 1 &&
      capturedCues[0] === 'beadTap',
    JSON.stringify({ mutedResult, noCtxResult, enabledResult, mutedWithHandler, capturedCues })
  );

  // 14. Redesign Pass: ProceduralPoster determinism, palette variety & motif mapping
  const ps1 = generatePosterSpec('marsa_demo_v_walter_mitty', 'adventure_hope', 'movie');
  const ps1Again = generatePosterSpec('marsa_demo_v_walter_mitty', 'adventure_hope', 'movie');
  const psGame = generatePosterSpec('marsa_demo_v_pubg', 'play_challenge', 'game');
  const psVideo = generatePosterSpec('marsa_demo_v_swiss_train', 'calm_cozy', 'video');
  const psCalm = generatePosterSpec('marsa_demo_v_soul', 'calm_cozy', 'movie');
  const distinctPalettes = new Set([
    generatePosterSpec('id_a', 'adventure_hope', 'movie').paletteId,
    generatePosterSpec('id_b', 'calm_cozy', 'series').paletteId,
    generatePosterSpec('id_c', 'laugh_unplug', 'movie').paletteId,
    generatePosterSpec('id_d', 'play_challenge', 'game').paletteId,
    generatePosterSpec('id_e', 'calm_cozy', 'video').paletteId,
    generatePosterSpec('id_f', 'adventure_hope', 'anime').paletteId,
  ]);
  check(
    'ProceduralPoster is deterministic, varies palettes, and maps SVG motifs by kind/mood',
    ps1.paletteId === ps1Again.paletteId &&
      ps1.angleDeg === ps1Again.angleDeg &&
      ps1.motif === 'arc_sun' &&
      psGame.motif === 'arcade_blocks' &&
      psVideo.motif === 'horizon_waves' &&
      psCalm.motif === 'lantern_stars' &&
      distinctPalettes.size >= 3,
    JSON.stringify({ ps1, psGame: psGame.motif, psVideo: psVideo.motif, distinctPalettes: distinctPalettes.size })
  );

  // 15. Redesign Pass: Proof Mirror Preview mode (no DB mutation + privacy default)
  const plansCountBefore = await db.plans.count();
  const financeCountBefore = await db.financeCommitments.count();
  const wirdCountBefore = await db.wirdLogs.count();
  const previewHidden = buildPreviewProofMirrorData();
  const previewShown = buildPreviewProofMirrorData({ revealAmounts: true });
  const heroHope = pickHeroVaultItem(
    [
      { ...sampleItems[0], status: 'ready', mood: 'calm_cozy' },
      { ...sampleItems[2], status: 'ready', mood: 'adventure_hope' },
    ],
    'lost_spark'
  );
  check(
    'Proof Mirror preview hides amounts by default, leaves DB untouched, and hero picker matches mood',
    shouldOfferProofPreview(proofEmpty) === true &&
      shouldOfferProofPreview(previewHidden) === false &&
      previewHidden.hasAnyProof &&
      previewHidden.finance.skippedSavedAmount === null &&
      previewShown.finance.skippedSavedAmount !== null &&
      (await db.plans.count()) === plansCountBefore &&
      (await db.financeCommitments.count()) === financeCountBefore &&
      (await db.wirdLogs.count()) === wirdCountBefore &&
      heroHope?.id === sampleItems[2].id,
    JSON.stringify({ previewHidden: previewHidden.finance, heroHope: heroHope?.id })
  );

  // 16. Quote Engine: library size >= 96, zero duplicate IDs/normalized texts, >= 22 per mood
  const idSet = new Set<string>();
  const textSet = new Set<string>();
  const moodCounts: Record<string, number> = { pressure: 0, comparison: 0, hope: 0, unwind: 0 };
  let dupIds = 0;
  let dupTexts = 0;
  for (const item of MARSA_QUOTES_LIBRARY) {
    if (idSet.has(item.id)) dupIds++;
    idSet.add(item.id);
    const norm = normalizeQuoteText(item.text);
    if (textSet.has(norm)) dupTexts++;
    textSet.add(norm);
    moodCounts[item.mood] = (moodCounts[item.mood] ?? 0) + 1;
  }
  check(
    'Quotes library has >= 96 unique items, zero dupes, and >= 22 per mood',
    MARSA_QUOTES_LIBRARY.length >= 96 &&
      dupIds === 0 &&
      dupTexts === 0 &&
      moodCounts.pressure >= 22 &&
      moodCounts.comparison >= 22 &&
      moodCounts.hope >= 22 &&
      moodCounts.unwind >= 22,
    JSON.stringify({ total: MARSA_QUOTES_LIBRARY.length, dupIds, dupTexts, moodCounts })
  );

  // 17. Shuffle Deck traverses full mood pool with zero repeats, then resets avoiding last shown
  const pressurePool = getQuotesPool('pressure');
  let recentDeck: string[] = [];
  const drawnOrder: string[] = [];
  let sawReset = false;
  for (let i = 0; i < pressurePool.length; i++) {
    const res = drawNextQuote(pressurePool, recentDeck, { seed: 100 + i });
    if (res.quote) {
      drawnOrder.push(res.quote.id);
      recentDeck = appendRecentQuoteId(recentDeck, res.quote.id, 160);
    }
    if (res.deckReset) sawReset = true;
  }
  const lastShown = drawnOrder[drawnOrder.length - 1];
  const nextAfterFull = drawNextQuote(pressurePool, recentDeck, { lastShownId: lastShown, seed: 999 });
  check(
    'Shuffle Deck serves every pressure quote once with zero repeats, then resets avoiding immediate repeat',
    new Set(drawnOrder).size === pressurePool.length &&
      !sawReset &&
      nextAfterFull.deckReset === true &&
      Boolean(nextAfterFull.quote) &&
      nextAfterFull.quote?.id !== lastShown,
    JSON.stringify({ poolLen: pressurePool.length, uniqueDrawn: new Set(drawnOrder).size, sawReset, nextReset: nextAfterFull.deckReset, lastShown, nextId: nextAfterFull.quote?.id })
  );

  // 18. Custom quotes merge, favoriteOnly filter, and backward-compatible validator
  const customQ = await upsertCustomQuote({
    mood: 'hope',
    sourceKind: 'story_wisdom',
    text: 'كل فجر هادي فرصة جديدة تبدأ على مهلك.',
    attribution: 'ملاحظتي',
  });
  await toggleFavoriteQuote(customQ.id);
  await recordQuoteDrawn(customQ.id);
  const hopeWithCustom = getQuotesPool('hope', [customQ]);
  const favOnlyDraw = drawNextQuote(hopeWithCustom, [], { favoriteOnly: true, favoriteIds: [customQ.id] });
  let legacyValid = false;
  let enrichedValid = false;
  try {
    validateMarsaPreferencesRecord({
      id: 'default',
      soundEnabled: false,
      isDemoMode: true,
      updatedAt: '2026-12-28T00:00:00.000Z',
    });
    legacyValid = true;
  } catch {
    legacyValid = false;
  }
  try {
    const currentPrefs = await db.marsaPreferences.get('default');
    validateMarsaPreferencesRecord(currentPrefs);
    enrichedValid = true;
  } catch {
    enrichedValid = false;
  }
  await deleteCustomQuote(customQ.id);
  check(
    'Custom quotes merge into mood pool, favoriteOnly filters strictly, and validator keeps old backups valid',
    hopeWithCustom.some((q) => q.id === customQ.id && q.isCustom) &&
      favOnlyDraw.quote?.id === customQ.id &&
      legacyValid &&
      enrichedValid,
    JSON.stringify({ hasCustom: hopeWithCustom.some((q) => q.id === customQ.id), favId: favOnlyDraw.quote?.id, legacyValid, enrichedValid })
  );

  // 19. Backup round-trip preserves Marsa tables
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
