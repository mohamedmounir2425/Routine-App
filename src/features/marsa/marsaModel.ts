import type { LifeTask } from '../../types/tasks';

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
  if (typeof value.updatedAt !== 'string') throw new Error('Invalid marsaPreferences.updatedAt');
}
