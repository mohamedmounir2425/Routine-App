import type { LifeTask } from '../../types/tasks';
import {
  MARSA_QUOTES_LIBRARY,
  MARSA_QUOTE_MOOD_LABELS,
  MARSA_QUOTE_SOURCE_LABELS,
  type MarsaCustomQuote,
  type MarsaQuoteItem,
  type MarsaQuoteMood,
  type MarsaQuoteSourceKind,
} from './marsaQuotesLibrary';

export {
  MARSA_QUOTES_LIBRARY,
  MARSA_QUOTE_MOOD_LABELS,
  MARSA_QUOTE_SOURCE_LABELS,
};
export type {
  MarsaCustomQuote,
  MarsaQuoteItem,
  MarsaQuoteMood,
  MarsaQuoteSourceKind,
};

// Domain model, curated serene prompts, pure helpers, and validators for «مِرسى» (Marsa).

export type MarsaMood =
  | 'heavy_pressure'
  | 'comparison_guilt'
  | 'lost_spark'
  | 'just_unplug';

export type MarsaVaultKind = 'movie' | 'series' | 'anime' | 'game' | 'video';
export type MarsaVaultContext = 'solo' | 'couple' | 'friends';
export type MarsaVaultMood =
  | 'adventure_hope'
  | 'laugh_unplug'
  | 'calm_cozy'
  | 'play_challenge';
export type MarsaVaultDuration = 'short' | 'session' | 'open';
export type MarsaVaultStatus = 'inbox' | 'ready' | 'completed';
export type MarsaMemoryStamp = 'recharged' | 'restored_hope' | 'good_night';

export interface MarsaVaultItem {
  id: string;
  title: string;
  kind: MarsaVaultKind;
  context: MarsaVaultContext;
  mood: MarsaVaultMood;
  duration: MarsaVaultDuration;
  status: MarsaVaultStatus;
  memoryStamp?: MarsaMemoryStamp | null;
  link?: string | null;
  note?: string | null;
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type MarsaRestSessionStatus = 'active' | 'completed' | 'ended_early';

export interface MarsaRestSession {
  id: string;
  durationMinutes: number;
  startedAt: string;
  plannedEndAt: string;
  endedAt?: string | null;
  status: MarsaRestSessionStatus;
  vaultItemId?: string | null;
  vaultItemTitle?: string | null;
  note?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MarsaGoodDayLetter {
  id: string;
  title?: string | null;
  body: string;
  writtenDate: string; // YYYY-MM-DD
  isSealed: boolean;
  openedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type MarsaSpiritualPromptKind = 'ayah' | 'dua' | 'meaning';

export interface MarsaSpiritualPrompt {
  id: string;
  kind: MarsaSpiritualPromptKind;
  text: string;
  source: string;
  whisper?: string;
}

export interface MarsaPreferences {
  id: 'default';
  soundEnabled: boolean;
  lastDoor?: MarsaMood | null;
  whyIStarted?: string | null;
  returnStepTitle?: string | null;
  lastConsciousDeferDate?: string | null;
  recentQuoteIds?: string[];
  favoriteQuoteIds?: string[];
  customQuotes?: MarsaCustomQuote[];
  isDemoMode: boolean;
  updatedAt: string;
}

export const MARSA_DHIKR_OPTIONS = [
  'أستغفر الله',
  'سبحان الله',
  'الحمد لله',
] as const;

export const MARSA_VAULT_KIND_LABELS: Record<MarsaVaultKind, string> = {
  movie: 'فيلم',
  series: 'مسلسل',
  anime: 'أنمي',
  game: 'لعبة',
  video: 'فيديو',
};

export const MARSA_VAULT_CONTEXT_LABELS: Record<MarsaVaultContext, string> = {
  solo: 'لوحدي',
  couple: 'مع مراتي',
  friends: 'مع صحابي',
};

export const MARSA_VAULT_MOOD_LABELS: Record<MarsaVaultMood, string> = {
  adventure_hope: 'مغامرة وأمل',
  laugh_unplug: 'ضحك وفصلان',
  calm_cozy: 'هادي ورايق',
  play_challenge: 'لعب وتحدي',
};

export const MARSA_VAULT_DURATION_LABELS: Record<MarsaVaultDuration, string> = {
  short: 'قصيرة',
  session: 'سهرة',
  open: 'مفتوح',
};

export const MARSA_MEMORY_STAMP_LABELS: Record<MarsaMemoryStamp, string> = {
  recharged: 'فصلني بجد',
  restored_hope: 'رجّعلي الأمل',
  good_night: 'سهرة حلوة',
};

export const MARSA_REST_DURATION_PRESETS = [
  { minutes: 20, label: '٢٠ د' },
  { minutes: 30, label: '٣٠ د' },
  { minutes: 60, label: 'ساعة' },
  { minutes: 90, label: 'ساعة ونص' },
  { minutes: 120, label: 'ساعتين' },
] as const;

export interface MarsaDoorConfig {
  id: MarsaMood;
  label: string;
  hint: string;
  roomTitle: string;
  iconKey: 'waves' | 'compass' | 'sunrise' | 'film';
}

export const MARSA_DOORS: readonly MarsaDoorConfig[] = [
  {
    id: 'heavy_pressure',
    label: 'زحمة شغل وضغط نفسي',
    hint: 'آية هادية وسبحة بسيطة تفك ضغط دماغك',
    roomTitle: 'كارت السكينة',
    iconKey: 'waves',
  },
  {
    id: 'comparison_guilt',
    label: 'مقارنة أو إحساس بالتقصير',
    hint: 'أدلة حقيقية من إنجازاتك تسكّت صوت المقارنة',
    roomTitle: 'مرآة الإثبات',
    iconKey: 'compass',
  },
  {
    id: 'lost_spark',
    label: 'فاقد الشغف ومحتاج أمل',
    hint: 'تذكير ليه بدأت + رسالة من يوم حلو + ترشيح مغامرة',
    roomTitle: 'كبسولة البداية',
    iconKey: 'sunrise',
  },
  {
    id: 'just_unplug',
    label: 'عايز أفصل وخلاص',
    hint: 'أفلامك وألعابك + مباراة اختيار سريعة بدل التدوير بالساعات',
    roomTitle: 'خزنة الفصلان',
    iconKey: 'film',
  },
] as const;

export const MARSA_SPIRITUAL_PROMPTS: readonly MarsaSpiritualPrompt[] = [
  {
    id: 'sp_inshirah',
    kind: 'ayah',
    text: 'فَإِنَّ مَعَ الْعُسْرِ يُسْرًا ۝ إِنَّ مَعَ الْعُسْرِ يُسْرًا',
    source: 'سورة الشرح · ٥–٦',
    whisper: 'معاه، مش بس بعده.',
  },
  {
    id: 'sp_talaq',
    kind: 'ayah',
    text: 'سَيَجْعَلُ اللَّهُ بَعْدَ عُسْرٍ يُسْرًا',
    source: 'سورة الطلاق · ٧',
    whisper: 'مفيش ثِقَل بيدوم.',
  },
  {
    id: 'sp_baqarah',
    kind: 'ayah',
    text: 'لَا يُكَلِّفُ اللَّهُ نَفْسًا إِلَّا وُسْعَهَا',
    source: 'سورة البقرة · ٢٨٦',
    whisper: 'مش مطلوب منك تشيل فوق طاقتك.',
  },
  {
    id: 'sp_rad',
    kind: 'ayah',
    text: 'أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ',
    source: 'سورة الرعد · ٢٨',
    whisper: 'هدوء القلب بيبدأ بخطوة بسيطة.',
  },
  {
    id: 'sp_duha',
    kind: 'ayah',
    text: 'مَا وَدَّعَكَ رَبُّكَ وَمَا قَلَىٰ',
    source: 'سورة الضحى · ٣',
    whisper: 'السكوت أحياناً راحة، مش بُعد.',
  },
  {
    id: 'sp_nur',
    kind: 'dua',
    text: 'يَا حَيُّ يَا قَيُّومُ بِرَحْمَتِكَ أَسْتَغِيثُ، أَصْلِحْ لِي شَأْنِي كُلَّهُ وَلَا تَكِلْنِي إِلَى نَفْسِي طَرْفَةَ عَيْنٍ',
    source: 'دعاء نبوي مأثور',
    whisper: 'سيب التدبير اللي يوجع دماغك.',
  },
  {
    id: 'sp_ham',
    kind: 'dua',
    text: 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْهَمِّ وَالْحَزَنِ، وَالْعَجْزِ وَالْكَسَلِ',
    source: 'دعاء نبوي مأثور',
    whisper: 'استعاذة هادية من ثِقَل البكرة واللي فات.',
  },
  {
    id: 'sp_sakina',
    kind: 'dua',
    text: 'اللَّهُمَّ آتِ نَفْسِي تَقْوَاهَا، وَزَكِّهَا أَنْتَ خَيْرُ مَنْ زَكَّاهَا',
    source: 'دعاء نبوي مأثور',
    whisper: 'كفاية تكون في سلام دلوقتي.',
  },
  {
    id: 'sp_rahma',
    kind: 'ayah',
    text: 'فَاصْبِرْ صَبْرًا جَمِيلًا',
    source: 'سورة المعارج · ٥',
    whisper: 'صبر من غير ضغط على نفسك.',
  },
  {
    id: 'sp_taha',
    kind: 'ayah',
    text: 'لَا تَخَافَا إِنَّنِي مَعَكُمَا أَسْمَعُ وَأَرَىٰ',
    source: 'سورة طه · ٤٦',
    whisper: 'إنت مش لوحدك في الزحمة دي.',
  },
  {
    id: 'sp_meaning_rest',
    kind: 'meaning',
    text: 'مش كل لحظة هدوء تضييع وقت. في أوقات الراحة نفسها هي الشغل الصح.',
    source: 'معنى للسكينة',
  },
  {
    id: 'sp_meaning_pace',
    kind: 'meaning',
    text: 'مش لازم تخلّص الدنيا الليلة. بكرة لسه موجود، وده وقتك تفصل.',
    source: 'معنى للسكينة',
  },
  {
    id: 'sp_meaning_enough',
    kind: 'meaning',
    text: 'اللي عملته النهاردة كفاية على طاقة النهاردة.',
    source: 'معنى للسكينة',
  },
  {
    id: 'sp_meaning_breath',
    kind: 'meaning',
    text: 'نَفَس واحد بطيء أصدق من عشر دقايق قلق في اللي لسه ما حصلش.',
    source: 'معنى للسكينة',
  },
] as const;

export function createEmptyMarsaPreferences(): MarsaPreferences {
  return {
    id: 'default',
    soundEnabled: false,
    lastDoor: null,
    whyIStarted: null,
    returnStepTitle: null,
    lastConsciousDeferDate: null,
    recentQuoteIds: [],
    favoriteQuoteIds: [],
    customQuotes: [],
    isDemoMode: false,
    updatedAt: new Date().toISOString(),
  };
}

export function getMarsaAtmosphereMood(door?: MarsaMood | null): MarsaMood {
  return door ?? 'heavy_pressure';
}

export function pickNextSpiritualPrompt(
  currentId?: string | null,
  prompts: readonly MarsaSpiritualPrompt[] = MARSA_SPIRITUAL_PROMPTS
): MarsaSpiritualPrompt {
  if (prompts.length === 0) {
    throw new Error('Spiritual prompts list must not be empty');
  }
  if (prompts.length === 1) return prompts[0];
  if (!currentId) return prompts[0];
  const idx = prompts.findIndex((p) => p.id === currentId);
  if (idx === -1) return prompts[0];
  return prompts[(idx + 1) % prompts.length];
}

export interface RippleBeadStep {
  count: number;
  completedCycle: boolean;
  illuminationRatio: number; // 0..1
  isFreshStart: boolean;
}

export function advanceRippleBead(currentCount: number, cycleSize = 33): RippleBeadStep {
  const safeSize = Math.max(1, Math.floor(cycleSize));
  const safeCurrent = Math.max(0, Math.floor(Number.isFinite(currentCount) ? currentCount : 0));

  if (safeCurrent >= safeSize) {
    return {
      count: 1,
      completedCycle: false,
      illuminationRatio: Math.min(1, 1 / safeSize),
      isFreshStart: true,
    };
  }

  const nextCount = safeCurrent + 1;
  return {
    count: nextCount,
    completedCycle: nextCount === safeSize,
    illuminationRatio: Math.min(1, nextCount / safeSize),
    isFreshStart: false,
  };
}

export interface MarsaVaultFilter {
  kind?: MarsaVaultKind | 'all';
  context?: MarsaVaultContext | 'all';
  mood?: MarsaVaultMood | 'all';
  duration?: MarsaVaultDuration | 'all';
  status?: MarsaVaultStatus | 'all';
}

export function filterVaultItems(
  items: readonly MarsaVaultItem[],
  filter: MarsaVaultFilter
): MarsaVaultItem[] {
  return items.filter((item) => {
    if (filter.kind && filter.kind !== 'all' && item.kind !== filter.kind) return false;
    if (filter.context && filter.context !== 'all' && item.context !== filter.context) return false;
    if (filter.mood && filter.mood !== 'all' && item.mood !== filter.mood) return false;
    if (filter.duration && filter.duration !== 'all' && item.duration !== filter.duration) return false;
    if (filter.status && filter.status !== 'all' && item.status !== filter.status) return false;
    return true;
  });
}

// ============================================================
// Batch 2 Pure Helpers (Tilt, Two-Card Duel, Horizon Timer, Bridges)
// ============================================================

/** Deterministic subtle ticket tilt in [-2, -1] or [1, 2] degrees based on id. */
export function getDeterministicTiltDeg(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const unsigned = hash >>> 0;
  const sign = unsigned % 2 === 0 ? 1 : -1;
  const magnitude = 1.1 + ((unsigned >>> 4) % 10) / 10; // 1.1 .. 2.0
  return Math.round(sign * magnitude * 10) / 10;
}

export type DuelPhase = 'empty' | 'duel' | 'winner';

export interface DuelState {
  phase: DuelPhase;
  round: number; // 1 or 2 max
  maxRounds: number;
  pair: [MarsaVaultItem, MarsaVaultItem] | null;
  challenger: MarsaVaultItem | null;
  winner: MarsaVaultItem | null;
}

function deterministicShuffle<T extends { id: string }>(
  items: readonly T[],
  seed: number
): T[] {
  const copy = [...items];
  let s = (seed || 1) >>> 0;
  for (let i = copy.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function initDuel(
  items: readonly MarsaVaultItem[],
  seed: number = Date.now()
): DuelState {
  if (items.length === 0) {
    return {
      phase: 'empty',
      round: 0,
      maxRounds: 2,
      pair: null,
      challenger: null,
      winner: null,
    };
  }
  if (items.length === 1) {
    return {
      phase: 'winner',
      round: 1,
      maxRounds: 1,
      pair: null,
      challenger: null,
      winner: items[0],
    };
  }
  const ordered = deterministicShuffle(items, seed);
  if (ordered.length === 2) {
    return {
      phase: 'duel',
      round: 1,
      maxRounds: 1,
      pair: [ordered[0], ordered[1]],
      challenger: null,
      winner: null,
    };
  }
  return {
    phase: 'duel',
    round: 1,
    maxRounds: 2,
    pair: [ordered[0], ordered[1]],
    challenger: ordered[2],
    winner: null,
  };
}

export function pickDuelWinner(state: DuelState, winnerId: string): DuelState {
  if (state.phase !== 'duel' || !state.pair) return state;
  const picked = state.pair.find((item) => item.id === winnerId);
  if (!picked) return state;

  if (state.round >= state.maxRounds || !state.challenger) {
    return {
      phase: 'winner',
      round: state.round,
      maxRounds: state.maxRounds,
      pair: null,
      challenger: null,
      winner: picked,
    };
  }

  return {
    phase: 'duel',
    round: state.round + 1,
    maxRounds: state.maxRounds,
    pair: [picked, state.challenger],
    challenger: null,
    winner: null,
  };
}

export interface HorizonTimerState {
  progress: number; // 0..1 (0 = sun high, 1 = sunset complete)
  remainingMinutes: number;
  elapsedMinutes: number;
  isFinished: boolean;
  calmLabel: string;
}

export function computeHorizonState(
  startedAtIso: string,
  plannedEndAtIso: string,
  nowMs: number = Date.now()
): HorizonTimerState {
  const startMs = Date.parse(startedAtIso);
  const endMs = Date.parse(plannedEndAtIso);
  const totalMs = Math.max(60_000, Number.isFinite(endMs - startMs) ? endMs - startMs : 60_000);
  const rawElapsed = Number.isFinite(startMs) ? Math.max(0, nowMs - startMs) : 0;
  const progress = Math.min(1, rawElapsed / totalMs);
  const remainingMs = Math.max(0, totalMs - rawElapsed);
  const remainingMinutes = Math.ceil(remainingMs / 60_000);
  const elapsedMinutes = Math.floor(Math.min(rawElapsed, totalMs) / 60_000);
  const isFinished = remainingMs <= 0;

  let calmLabel: string;
  if (isFinished) {
    calmLabel = 'خلصت رخصة الراحة بهدوء';
  } else if (remainingMinutes <= 2) {
    calmLabel = 'قرّبت تخلص… لحظات هادية';
  } else if (remainingMinutes <= 5) {
    calmLabel = 'باقي دقايق بسيطة';
  } else if (remainingMinutes <= 12) {
    calmLabel = 'حوالي ١٠ دقايق راحة';
  } else if (remainingMinutes <= 22) {
    calmLabel = 'حوالي ربع ساعة لسه قدامك';
  } else if (remainingMinutes <= 40) {
    calmLabel = 'حوالي نص ساعة لسه معاك';
  } else if (remainingMinutes <= 75) {
    calmLabel = 'حوالي ساعة راحة صافية';
  } else if (remainingMinutes <= 105) {
    calmLabel = 'أكتر من ساعة وربع بهدوء';
  } else {
    calmLabel = 'لسه وقتك واسع ومريح';
  }

  return {
    progress,
    remainingMinutes,
    elapsedMinutes,
    isFinished,
    calmLabel,
  };
}

export function pickAdventureHopeSuggestion(
  items: readonly MarsaVaultItem[]
): MarsaVaultItem | null {
  return (
    items.find((item) => item.status === 'ready' && item.mood === 'adventure_hope') ??
    null
  );
}

export function pickSmallestOpenTaskForReturn(
  tasks: readonly LifeTask[],
  todayStr: string
): LifeTask | null {
  const open = tasks.filter(
    (t) =>
      !t.isCompleted &&
      t.status !== 'DONE' &&
      !t.isSomeday &&
      typeof t.title === 'string' &&
      t.title.trim().length > 0
  );
  if (open.length === 0) return null;

  const dueToday = open.filter((t) => t.dueDate === todayStr);
  const pool = dueToday.length > 0 ? dueToday : open;

  const sorted = [...pool].sort((a, b) => {
    const estA = typeof a.estimatedMinutes === 'number' && a.estimatedMinutes > 0 ? a.estimatedMinutes : 25;
    const estB = typeof b.estimatedMinutes === 'number' && b.estimatedMinutes > 0 ? b.estimatedMinutes : 25;
    if (estA !== estB) return estA - estB;
    return (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99');
  });

  return sorted[0] ?? null;
}

// ============================================================
// Batch 3 Pure Helpers (Proof Mirror, Good-Day Letters, Start Capsule)
// Structural row interfaces avoid importing peer spaces (boundary-safe).
// ============================================================

export interface ProofPlanRow {
  id: string;
  title: string;
  description?: string;
  status: string;
  updatedAt?: string;
  createdAt?: string;
}

export interface ProofMilestoneRow {
  id: string;
  planId: string;
  title: string;
  isCompleted: boolean;
  completedAt?: string;
}

export interface ProofTaskRow {
  id: string;
  title: string;
  isCompleted: boolean;
  status?: string;
  completedAt?: string;
  updatedAt?: string;
  dueDate?: string;
}

export interface ProofFinanceProfileRow {
  currency?: string;
  hideBalances?: boolean;
}

export interface ProofCommitmentRow {
  id: string;
  title: string;
  paidCycles: readonly string[];
}

export interface ProofWishlistRow {
  id: string;
  title: string;
  estimatedPrice: number;
  status: string;
}

export interface ProofPrayerLogRow {
  logDate: string;
  status: string;
}

export interface ProofAzkarLogRow {
  date: string;
  isFullyCompleted: boolean;
}

export interface ProofWirdLogRow {
  logDate: string;
  charityAmount?: number | null;
}

export interface ProofQuranLogRow {
  logDate: string;
}

export interface ProofMirrorInput {
  plans: readonly ProofPlanRow[];
  milestones: readonly ProofMilestoneRow[];
  tasks: readonly ProofTaskRow[];
  financeProfile?: ProofFinanceProfileRow | null;
  financeCommitments: readonly ProofCommitmentRow[];
  financeWishlist: readonly ProofWishlistRow[];
  prayerDailyLogs: readonly ProofPrayerLogRow[];
  azkarLogs: readonly ProofAzkarLogRow[];
  wirdLogs: readonly ProofWirdLogRow[];
  quranLogs: readonly ProofQuranLogRow[];
}

export interface ProofWinItem {
  id: string;
  kind: 'plan' | 'milestone' | 'task';
  title: string;
  dateLabel?: string;
  sortKey: string;
}

export interface ProofMirrorSnapshot {
  plans: {
    hasData: boolean;
    recentWins: ProofWinItem[];
    totalCompletedCount: number;
  };
  finance: {
    hasData: boolean;
    paidCommitmentsCount: number;
    paidCyclesTotal: number;
    paidTitles: string[];
    skippedWishlistCount: number;
    skippedTitles: string[];
    /** Null unless caller explicitly passes revealAmounts: true */
    skippedSavedAmount: number | null;
    currency: string;
    hideBalancesByProfile: boolean;
  };
  worship: {
    hasData: boolean;
    steadyDaysCount: number;
    charityMomentsCount: number;
    azkarSessionsCount: number;
    quranSessionsCount: number;
  };
  hasAnyProof: boolean;
}

export function buildProofMirrorData(
  input: ProofMirrorInput,
  options: { revealAmounts?: boolean } = {}
): ProofMirrorSnapshot {
  const revealAmounts = options.revealAmounts === true;

  // 1) Plans & Tasks — completed wins only (newest first, up to 5)
  const allWins: ProofWinItem[] = [];
  for (const plan of input.plans) {
    if (plan.status !== 'completed' || !plan.title?.trim()) continue;
    const raw = plan.updatedAt || plan.createdAt || '';
    allWins.push({
      id: `plan:${plan.id}`,
      kind: 'plan',
      title: plan.title.trim(),
      dateLabel: raw ? raw.slice(0, 10) : undefined,
      sortKey: raw || '0000-00-00',
    });
  }
  for (const ms of input.milestones) {
    if (!ms.isCompleted || !ms.title?.trim()) continue;
    const raw = ms.completedAt || '';
    allWins.push({
      id: `ms:${ms.id}`,
      kind: 'milestone',
      title: ms.title.trim(),
      dateLabel: raw ? raw.slice(0, 10) : undefined,
      sortKey: raw || '0000-00-00',
    });
  }
  for (const task of input.tasks) {
    const done = task.isCompleted || task.status === 'DONE';
    if (!done || !task.title?.trim()) continue;
    const raw = task.completedAt || task.updatedAt || task.dueDate || '';
    allWins.push({
      id: `task:${task.id}`,
      kind: 'task',
      title: task.title.trim(),
      dateLabel: raw ? raw.slice(0, 10) : undefined,
      sortKey: raw || '0000-00-00',
    });
  }
  allWins.sort((a, b) => b.sortKey.localeCompare(a.sortKey));

  // 2) Finance — paid commitments & skipped wishlist items (amounts hidden by default!)
  const paidCommitments = input.financeCommitments.filter(
    (c) => Array.isArray(c.paidCycles) && c.paidCycles.length > 0
  );
  const paidCyclesTotal = paidCommitments.reduce(
    (sum, c) => sum + c.paidCycles.length,
    0
  );
  const paidTitles = paidCommitments.slice(0, 3).map((c) => c.title.trim()).filter(Boolean);

  const skippedItems = input.financeWishlist.filter((w) => w.status === 'skipped');
  const skippedTitles = skippedItems.slice(0, 3).map((w) => w.title.trim()).filter(Boolean);
  const rawSkippedSum = skippedItems.reduce(
    (sum, w) => sum + (Number.isFinite(w.estimatedPrice) ? Math.max(0, w.estimatedPrice) : 0),
    0
  );
  const financeHasData = paidCommitments.length > 0 || skippedItems.length > 0;

  // 3) Worship — calm steady days & charity moments (zero missed counts, zero amounts)
  const steadyDays = new Set<string>();
  for (const p of input.prayerDailyLogs) {
    if (p.status !== 'missed' && p.logDate) steadyDays.add(p.logDate);
  }
  let azkarSessionsCount = 0;
  for (const a of input.azkarLogs) {
    if (a.isFullyCompleted && a.date) {
      steadyDays.add(a.date);
      azkarSessionsCount++;
    }
  }
  let charityMomentsCount = 0;
  for (const w of input.wirdLogs) {
    if (w.logDate) steadyDays.add(w.logDate);
    if (typeof w.charityAmount === 'number' && w.charityAmount > 0) {
      charityMomentsCount++;
    }
  }
  const quranSessionsCount = input.quranLogs.length;
  for (const q of input.quranLogs) {
    if (q.logDate) steadyDays.add(q.logDate);
  }

  const worshipHasData =
    steadyDays.size > 0 ||
    charityMomentsCount > 0 ||
    azkarSessionsCount > 0 ||
    quranSessionsCount > 0;

  return {
    plans: {
      hasData: allWins.length > 0,
      recentWins: allWins.slice(0, 5),
      totalCompletedCount: allWins.length,
    },
    finance: {
      hasData: financeHasData,
      paidCommitmentsCount: paidCommitments.length,
      paidCyclesTotal,
      paidTitles,
      skippedWishlistCount: skippedItems.length,
      skippedTitles,
      skippedSavedAmount: revealAmounts ? Math.round(rawSkippedSum) : null,
      currency: input.financeProfile?.currency?.trim() || 'ج.م',
      hideBalancesByProfile: Boolean(input.financeProfile?.hideBalances),
    },
    worship: {
      hasData: worshipHasData,
      steadyDaysCount: steadyDays.size,
      charityMomentsCount,
      azkarSessionsCount,
      quranSessionsCount,
    },
    hasAnyProof: allWins.length > 0 || financeHasData || worshipHasData,
  };
}

export function pickRandomGoodDayLetter(
  letters: readonly MarsaGoodDayLetter[],
  options: {
    preferSealed?: boolean;
    excludeId?: string | null;
    seed?: number;
  } = {}
): MarsaGoodDayLetter | null {
  if (letters.length === 0) return null;
  const preferSealed = options.preferSealed !== false;
  const sealed = letters.filter((l) => l.isSealed);
  let pool = preferSealed && sealed.length > 0 ? sealed : [...letters];

  if (options.excludeId && pool.length > 1) {
    const filtered = pool.filter((l) => l.id !== options.excludeId);
    if (filtered.length > 0) pool = filtered;
  }

  const seed = options.seed ?? Date.now();
  const idx = Math.abs(Math.floor(seed)) % pool.length;
  return pool[idx] ?? null;
}

export interface StartCapsuleData {
  whyLine: string;
  whySource: 'marsa' | 'plan' | 'fallback';
  featuredLetter: MarsaGoodDayLetter | null;
  sealedLettersCount: number;
  totalLettersCount: number;
  suggestedTicket: MarsaVaultItem | null;
}

export function buildStartCapsuleData(input: {
  whyIStarted?: string | null;
  activePlans: readonly ProofPlanRow[];
  letters: readonly MarsaGoodDayLetter[];
  vaultItems: readonly MarsaVaultItem[];
  seed?: number;
}): StartCapsuleData {
  const customWhy = input.whyIStarted?.trim();
  const firstActivePlan = input.activePlans.find((p) => p.status === 'active');
  const planWhy =
    firstActivePlan?.description?.trim() || firstActivePlan?.title?.trim() || '';

  let whyLine: string;
  let whySource: StartCapsuleData['whySource'];
  if (customWhy) {
    whyLine = customWhy;
    whySource = 'marsa';
  } else if (planWhy) {
    whyLine = planWhy;
    whySource = 'plan';
  } else {
    whyLine = 'علشان أبني حياة هادية ومتوازنة أعيشها بحضور، مش بس أجري فيها.';
    whySource = 'fallback';
  }

  const sealedLettersCount = input.letters.filter((l) => l.isSealed).length;
  const featuredLetter = pickRandomGoodDayLetter(input.letters, {
    preferSealed: true,
    seed: input.seed ?? 0,
  });
  const suggestedTicket = pickAdventureHopeSuggestion(input.vaultItems);

  return {
    whyLine,
    whySource,
    featuredLetter,
    sealedLettersCount,
    totalLettersCount: input.letters.length,
    suggestedTicket,
  };
}

// ============================================================
// Redesign Pass Helpers (Procedural Posters, Proof Preview, Hero Picker)
// ============================================================

export type PosterMotif =
  | 'arc_sun'
  | 'lantern_stars'
  | 'arcade_blocks'
  | 'cinema_frames'
  | 'horizon_waves';

export interface PosterSpec {
  paletteId: string;
  bgFrom: string;
  bgTo: string;
  glow: string;
  accent: string;
  motif: PosterMotif;
  angleDeg: number;
}

const POSTER_PALETTES: ReadonlyArray<{
  id: string;
  bgFrom: string;
  bgTo: string;
  glow: string;
  accent: string;
}> = [
  { id: 'petrol_amber', bgFrom: '#0d2b3a', bgTo: '#1c1824', glow: 'rgba(228, 166, 78, 0.42)', accent: '#f0bd70' },
  { id: 'burgundy_rosewood', bgFrom: '#3d1a26', bgTo: '#1a1119', glow: 'rgba(218, 146, 134, 0.36)', accent: '#eab0a4' },
  { id: 'slate_gold', bgFrom: '#232c3d', bgTo: '#151822', glow: 'rgba(212, 184, 114, 0.36)', accent: '#e5cb8a' },
  { id: 'forest_cream', bgFrom: '#163029', bgTo: '#111a18', glow: 'rgba(222, 206, 164, 0.34)', accent: '#e3d4ad' },
  { id: 'indigo_copper', bgFrom: '#1e2246', bgTo: '#181426', glow: 'rgba(216, 136, 92, 0.38)', accent: '#e9a47c' },
  { id: 'espresso_terracotta', bgFrom: '#382219', bgTo: '#1a1312', glow: 'rgba(226, 144, 96, 0.38)', accent: '#ecab82' },
  { id: 'ocean_seafoam', bgFrom: '#0f2f3c', bgTo: '#0c1c28', glow: 'rgba(132, 206, 198, 0.32)', accent: '#99dcd5' },
  { id: 'plum_champagne', bgFrom: '#311f3b', bgTo: '#171321', glow: 'rgba(232, 202, 152, 0.34)', accent: '#ebd0a4' },
  { id: 'olive_ochre', bgFrom: '#2a2e1f', bgTo: '#151814', glow: 'rgba(218, 178, 92, 0.36)', accent: '#e4c274' },
  { id: 'cobalt_peach', bgFrom: '#1b2d4c', bgTo: '#1a1b2e', glow: 'rgba(240, 168, 128, 0.36)', accent: '#f4bc9a' },
];

function fnv1aHash(str: string): number {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function generatePosterSpec(
  id: string,
  mood: MarsaVaultMood,
  kind: MarsaVaultKind
): PosterSpec {
  const hash = fnv1aHash(`${id}:${mood}:${kind}`);
  const palette = POSTER_PALETTES[hash % POSTER_PALETTES.length];

  let motif: PosterMotif;
  if (kind === 'game' || mood === 'play_challenge') {
    motif = 'arcade_blocks';
  } else if (kind === 'video') {
    motif = 'horizon_waves';
  } else if (mood === 'adventure_hope') {
    motif = 'arc_sun';
  } else if (mood === 'calm_cozy') {
    motif = 'lantern_stars';
  } else {
    motif = 'cinema_frames';
  }

  const angleDeg = 132 + ((hash >>> 8) % 44); // 132..175 deg

  return {
    paletteId: palette.id,
    bgFrom: palette.bgFrom,
    bgTo: palette.bgTo,
    glow: palette.glow,
    accent: palette.accent,
    motif,
    angleDeg,
  };
}

export function shouldOfferProofPreview(snapshot: ProofMirrorSnapshot): boolean {
  return (
    !snapshot.plans.hasData ||
    !snapshot.finance.hasData ||
    !snapshot.worship.hasData
  );
}

/**
 * Pure local preview examples for Proof Mirror — NEVER touches Plans/Finance/Worship tables.
 * Respects privacy by hiding Finance amounts unless revealAmounts === true.
 */
export function buildPreviewProofMirrorData(
  options: { revealAmounts?: boolean } = {}
): ProofMirrorSnapshot {
  const revealAmounts = options.revealAmounts === true;
  return {
    plans: {
      hasData: true,
      totalCompletedCount: 4,
      recentWins: [
        {
          id: 'preview:ms1',
          kind: 'milestone',
          title: 'ترتيب خطة الشغل للأسبوع بهدوء',
          dateLabel: 'مثال',
          sortKey: '9999-04',
        },
        {
          id: 'preview:t1',
          kind: 'task',
          title: 'مذاكرة ٢٠ دقيقة من الكورس بدون تشتيت',
          dateLabel: 'مثال',
          sortKey: '9999-03',
        },
        {
          id: 'preview:t2',
          kind: 'task',
          title: 'إنهاء مراجعة مهمة كانت مؤجلة من أسبوع',
          dateLabel: 'مثال',
          sortKey: '9999-02',
        },
        {
          id: 'preview:p1',
          kind: 'plan',
          title: 'تنظيم ركن القراءة في البيت',
          dateLabel: 'مثال',
          sortKey: '9999-01',
        },
      ],
    },
    finance: {
      hasData: true,
      paidCommitmentsCount: 3,
      paidCyclesTotal: 7,
      paidTitles: ['فاتورة الإنترنت', 'الكهرباء', 'جمعية الشغل'],
      skippedWishlistCount: 2,
      skippedTitles: ['سماعة زيادة عن الحاجة', 'طلب دليفري متأخر'],
      skippedSavedAmount: revealAmounts ? 1850 : null,
      currency: 'ج.م',
      hideBalancesByProfile: true,
    },
    worship: {
      hasData: true,
      steadyDaysCount: 12,
      charityMomentsCount: 3,
      azkarSessionsCount: 9,
      quranSessionsCount: 7,
    },
    hasAnyProof: true,
  };
}

export function pickHeroVaultItem(
  items: readonly MarsaVaultItem[],
  activeMood: MarsaMood | null,
  offset = 0
): MarsaVaultItem | null {
  const ready = items.filter((item) => item.status === 'ready');
  if (ready.length === 0) return null;

  let pool: MarsaVaultItem[];
  if (activeMood === 'lost_spark') {
    const hope = ready.filter((i) => i.mood === 'adventure_hope');
    pool = hope.length > 0 ? hope : ready;
  } else if (activeMood === 'just_unplug') {
    const unplug = ready.filter(
      (i) => i.mood === 'laugh_unplug' || i.mood === 'calm_cozy'
    );
    pool = unplug.length > 0 ? unplug : ready;
  } else if (activeMood === 'heavy_pressure') {
    const calm = ready.filter((i) => i.mood === 'calm_cozy');
    pool = calm.length > 0 ? calm : ready;
  } else if (activeMood === 'comparison_guilt') {
    const warm = ready.filter(
      (i) => i.mood === 'adventure_hope' || i.mood === 'laugh_unplug'
    );
    pool = warm.length > 0 ? warm : ready;
  } else {
    pool = ready;
  }

  const idx = ((offset % pool.length) + pool.length) % pool.length;
  return pool[idx] ?? null;
}

// ============================================================
// Non-Repeating Quote Engine (Shuffle Deck)
// ============================================================

const VALID_QUOTE_MOODS = new Set<string>(['pressure', 'comparison', 'hope', 'unwind']);
const VALID_QUOTE_SOURCES = new Set<string>(['quran', 'dua', 'reflection', 'story_wisdom']);

export function normalizeQuoteText(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/[\u064B-\u065F]|\u0670|\u0640|[\u06D6-\u06DD]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function mapSpaceMoodToQuoteMood(
  mood?: MarsaMood | 'all' | null
): MarsaQuoteMood | 'all' {
  if (!mood || mood === 'all') return 'all';
  switch (mood) {
    case 'heavy_pressure':
      return 'pressure';
    case 'comparison_guilt':
      return 'comparison';
    case 'lost_spark':
      return 'hope';
    case 'just_unplug':
      return 'unwind';
  }
}

export type QuoteLibrarySourceFilter =
  | MarsaQuoteSourceKind
  | 'all'
  | 'spiritual'
  | 'custom'
  | 'favorites';

export function getQuotesPool(
  mood: MarsaQuoteMood | 'all',
  customQuotes: readonly MarsaCustomQuote[] = [],
  options: {
    sourceFilter?: QuoteLibrarySourceFilter;
    favoriteIds?: readonly string[];
    favoriteOnly?: boolean;
    searchQuery?: string;
  } = {}
): MarsaQuoteItem[] {
  const customItems: MarsaQuoteItem[] = customQuotes.map((q) => ({
    id: q.id,
    mood: q.mood,
    sourceKind: q.sourceKind,
    text: q.text,
    attribution: q.attribution ?? undefined,
    shortTag: q.shortTag ?? undefined,
    isCustom: true,
    createdAt: q.createdAt,
  }));

  const favSet = new Set(options.favoriteIds ?? []);
  const sourceFilter = options.sourceFilter ?? 'all';
  const queryNorm = options.searchQuery ? normalizeQuoteText(options.searchQuery) : '';

  return [...customItems, ...MARSA_QUOTES_LIBRARY].filter((item) => {
    if (mood !== 'all' && item.mood !== mood) return false;
    if (options.favoriteOnly && !favSet.has(item.id)) return false;

    if (sourceFilter === 'spiritual') {
      if (item.sourceKind !== 'quran' && item.sourceKind !== 'dua') return false;
    } else if (sourceFilter === 'custom') {
      if (!item.isCustom) return false;
    } else if (sourceFilter === 'favorites') {
      if (!favSet.has(item.id)) return false;
    } else if (sourceFilter !== 'all' && item.sourceKind !== sourceFilter) {
      return false;
    }

    if (queryNorm) {
      const hay = normalizeQuoteText(
        `${item.text} ${item.attribution ?? ''} ${item.shortTag ?? ''}`
      );
      if (!hay.includes(queryNorm)) return false;
    }

    return true;
  });
}

export interface DrawQuoteResult {
  quote: MarsaQuoteItem | null;
  deckReset: boolean;
  unseenRemaining: number;
}

/**
 * True non-repeating Shuffle Deck:
 * Draws only from unseen IDs in the pool. When the whole pool is exhausted,
 * begins a new round while avoiding repeating lastShownId immediately.
 */
export function drawNextQuote(
  pool: readonly MarsaQuoteItem[],
  recentIds: readonly string[],
  options: {
    favoriteOnly?: boolean;
    favoriteIds?: readonly string[];
    lastShownId?: string | null;
    seed?: number;
  } = {}
): DrawQuoteResult {
  const favSet = new Set(options.favoriteIds ?? []);
  const effectivePool = options.favoriteOnly
    ? pool.filter((item) => favSet.has(item.id))
    : [...pool];

  if (effectivePool.length === 0) {
    return { quote: null, deckReset: false, unseenRemaining: 0 };
  }

  if (effectivePool.length === 1) {
    return { quote: effectivePool[0], deckReset: false, unseenRemaining: 0 };
  }

  const recentSet = new Set(recentIds);
  const unseen = effectivePool.filter((item) => !recentSet.has(item.id));
  const seed = options.seed ?? Date.now();

  if (unseen.length > 0) {
    const idx = Math.abs(Math.floor(fnv1aHash(`${seed}:${unseen.length}:${recentIds.length}`))) % unseen.length;
    return {
      quote: unseen[idx],
      deckReset: false,
      unseenRemaining: unseen.length - 1,
    };
  }

  // Whole deck completed — reset round while avoiding immediate repeat of lastShownId
  const lastId = options.lastShownId ?? recentIds[recentIds.length - 1] ?? null;
  const freshPool =
    lastId && effectivePool.length > 1
      ? effectivePool.filter((item) => item.id !== lastId)
      : effectivePool;
  const idx = Math.abs(Math.floor(fnv1aHash(`reset:${seed}:${freshPool.length}`))) % freshPool.length;
  return {
    quote: freshPool[idx],
    deckReset: true,
    unseenRemaining: effectivePool.length - 1,
  };
}

export function appendRecentQuoteId(
  recentIds: readonly string[],
  id: string,
  maxSize = 160
): string[] {
  const safeMax = Math.max(1, Math.floor(maxSize));
  const deduped = recentIds.filter((existing) => existing !== id);
  deduped.push(id);
  if (deduped.length > safeMax) {
    return deduped.slice(deduped.length - safeMax);
  }
  return deduped;
}

export function computeMoodDeckProgress(
  pool: readonly MarsaQuoteItem[],
  recentIds: readonly string[]
): { seenCount: number; totalCount: number } {
  if (pool.length === 0) return { seenCount: 0, totalCount: 0 };
  const recentSet = new Set(recentIds);
  const seenCount = pool.filter((item) => recentSet.has(item.id)).length;
  return { seenCount, totalCount: pool.length };
}

// ============================================================
// Record Validators (used by Dexie backup/restore)
// ============================================================

const VALID_MOODS = new Set<string>(['heavy_pressure', 'comparison_guilt', 'lost_spark', 'just_unplug']);
const VALID_VAULT_KINDS = new Set<string>(['movie', 'series', 'anime', 'game', 'video']);
const VALID_VAULT_CONTEXTS = new Set<string>(['solo', 'couple', 'friends']);
const VALID_VAULT_MOODS = new Set<string>(['adventure_hope', 'laugh_unplug', 'calm_cozy', 'play_challenge']);
const VALID_VAULT_DURATIONS = new Set<string>(['short', 'session', 'open']);
const VALID_VAULT_STATUSES = new Set<string>(['inbox', 'ready', 'completed']);
const VALID_MEMORY_STAMPS = new Set<string>(['recharged', 'restored_hope', 'good_night']);
const VALID_SESSION_STATUSES = new Set<string>(['active', 'completed', 'ended_early']);
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export function validateMarsaVaultItemRecord(value: unknown): asserts value is MarsaVaultItem {
  if (!isRecord(value)) throw new Error('Invalid marsaVaultItem record');
  if (typeof value.id !== 'string' || !value.id.trim()) throw new Error('Invalid marsaVaultItem.id');
  if (typeof value.title !== 'string' || !value.title.trim()) throw new Error('Invalid marsaVaultItem.title');
  if (typeof value.kind !== 'string' || !VALID_VAULT_KINDS.has(value.kind)) throw new Error('Invalid marsaVaultItem.kind');
  if (typeof value.context !== 'string' || !VALID_VAULT_CONTEXTS.has(value.context)) throw new Error('Invalid marsaVaultItem.context');
  if (typeof value.mood !== 'string' || !VALID_VAULT_MOODS.has(value.mood)) throw new Error('Invalid marsaVaultItem.mood');
  if (typeof value.duration !== 'string' || !VALID_VAULT_DURATIONS.has(value.duration)) throw new Error('Invalid marsaVaultItem.duration');
  if (typeof value.status !== 'string' || !VALID_VAULT_STATUSES.has(value.status)) throw new Error('Invalid marsaVaultItem.status');
  if (value.memoryStamp !== undefined && value.memoryStamp !== null) {
    if (typeof value.memoryStamp !== 'string' || !VALID_MEMORY_STAMPS.has(value.memoryStamp)) {
      throw new Error('Invalid marsaVaultItem.memoryStamp');
    }
  }
  if (typeof value.createdAt !== 'string' || typeof value.updatedAt !== 'string') {
    throw new Error('Invalid marsaVaultItem timestamps');
  }
}

export function validateMarsaRestSessionRecord(value: unknown): asserts value is MarsaRestSession {
  if (!isRecord(value)) throw new Error('Invalid marsaRestSession record');
  if (typeof value.id !== 'string' || !value.id.trim()) throw new Error('Invalid marsaRestSession.id');
  if (!Number.isFinite(value.durationMinutes) || Number(value.durationMinutes) <= 0) {
    throw new Error('Invalid marsaRestSession.durationMinutes');
  }
  if (typeof value.status !== 'string' || !VALID_SESSION_STATUSES.has(value.status)) {
    throw new Error('Invalid marsaRestSession.status');
  }
  if (
    typeof value.startedAt !== 'string' ||
    typeof value.plannedEndAt !== 'string' ||
    typeof value.createdAt !== 'string' ||
    typeof value.updatedAt !== 'string'
  ) {
    throw new Error('Invalid marsaRestSession timestamps');
  }
}

export function validateMarsaGoodDayLetterRecord(value: unknown): asserts value is MarsaGoodDayLetter {
  if (!isRecord(value)) throw new Error('Invalid marsaGoodDayLetter record');
  if (typeof value.id !== 'string' || !value.id.trim()) throw new Error('Invalid marsaGoodDayLetter.id');
  if (typeof value.body !== 'string' || !value.body.trim()) throw new Error('Invalid marsaGoodDayLetter.body');
  if (typeof value.writtenDate !== 'string' || !ISO_DATE_RE.test(value.writtenDate)) {
    throw new Error('Invalid marsaGoodDayLetter.writtenDate');
  }
  if (typeof value.isSealed !== 'boolean') throw new Error('Invalid marsaGoodDayLetter.isSealed');
  if (typeof value.createdAt !== 'string' || typeof value.updatedAt !== 'string') {
    throw new Error('Invalid marsaGoodDayLetter timestamps');
  }
}

export function validateMarsaPreferencesRecord(value: unknown): asserts value is MarsaPreferences {
  if (!isRecord(value)) throw new Error('Invalid marsaPreferences record');
  if (value.id !== 'default') throw new Error('Invalid marsaPreferences.id');
  if (typeof value.soundEnabled !== 'boolean') throw new Error('Invalid marsaPreferences.soundEnabled');
  if (typeof value.isDemoMode !== 'boolean') throw new Error('Invalid marsaPreferences.isDemoMode');
  if (value.lastDoor !== undefined && value.lastDoor !== null) {
    if (typeof value.lastDoor !== 'string' || !VALID_MOODS.has(value.lastDoor)) {
      throw new Error('Invalid marsaPreferences.lastDoor');
    }
  }
  if (value.recentQuoteIds !== undefined) {
    if (!Array.isArray(value.recentQuoteIds) || value.recentQuoteIds.some((id) => typeof id !== 'string')) {
      throw new Error('Invalid marsaPreferences.recentQuoteIds');
    }
  }
  if (value.favoriteQuoteIds !== undefined) {
    if (!Array.isArray(value.favoriteQuoteIds) || value.favoriteQuoteIds.some((id) => typeof id !== 'string')) {
      throw new Error('Invalid marsaPreferences.favoriteQuoteIds');
    }
  }
  if (value.customQuotes !== undefined) {
    if (!Array.isArray(value.customQuotes)) {
      throw new Error('Invalid marsaPreferences.customQuotes');
    }
    for (const q of value.customQuotes) {
      if (
        !isRecord(q) ||
        typeof q.id !== 'string' ||
        !q.id.trim() ||
        typeof q.text !== 'string' ||
        !q.text.trim() ||
        typeof q.mood !== 'string' ||
        !VALID_QUOTE_MOODS.has(q.mood) ||
        typeof q.sourceKind !== 'string' ||
        !VALID_QUOTE_SOURCES.has(q.sourceKind) ||
        typeof q.createdAt !== 'string'
      ) {
        throw new Error('Invalid marsaPreferences.customQuotes entry');
      }
    }
  }
  if (typeof value.updatedAt !== 'string') throw new Error('Invalid marsaPreferences.updatedAt');
}
