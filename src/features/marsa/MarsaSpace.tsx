import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { liveQuery } from 'dexie';
import {
  Anchor,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Clock,
  Compass,
  Feather,
  Heart,
  Maximize2,
  Moon,
  MoreHorizontal,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Sun,
  Sunrise,
  Trash2,
  Volume2,
  VolumeX,
  Wallet,
  CheckCircle2,
} from 'lucide-react';
import { toast } from 'sonner';
import '@fontsource/amiri/400.css';
import '@fontsource/amiri/700.css';
import { db } from '../../db/database';
import { toggleTaskCompletion } from '../../db/taskQueries';
import type { GoalPlan, LifeTask } from '../../types';
import { getLocalDateString } from '../../utils/dateUtils';
import { triggerHaptic } from '../../utils/haptics';
import { playMarsaCue } from './marsaAudio';
import {
  MARSA_QUOTE_SOURCE_LABELS,
  MARSA_VAULT_CONTEXT_LABELS,
  MARSA_VAULT_DURATION_LABELS,
  MARSA_VAULT_KIND_LABELS,
  MARSA_VAULT_MOOD_LABELS,
  buildProofMirrorData,
  buildStartCapsuleData,
  createEmptyMarsaPreferences,
  drawNextQuote,
  getMarsaAtmosphereMood,
  getQuotesPool,
  mapSpaceMoodToQuoteMood,
  pickHeroVaultItem,
  pickRandomGoodDayLetter,
  pickSmallestOpenTaskForReturn,
  type MarsaGoodDayLetter,
  type MarsaMemoryStamp,
  type MarsaMood,
  type MarsaPreferences,
  type MarsaQuoteItem,
  type MarsaRestSession,
  type MarsaVaultItem,
  type ProofAzkarLogRow,
  type ProofCommitmentRow,
  type ProofFinanceProfileRow,
  type ProofMilestoneRow,
  type ProofPrayerLogRow,
  type ProofQuranLogRow,
  type ProofWirdLogRow,
  type ProofWishlistRow,
} from './marsaModel';
import {
  clearAllMarsaData,
  ensureMarsaInitialized,
  seedMarsaDemoData,
} from './marsaDemoData';
import {
  completeRestSession,
  createRestSession,
  deferRemainingTodayTasksToTomorrow,
  extendRestSession,
  openGoodDayLetter,
  recordQuoteDrawn,
  resealGoodDayLetter,
  returnVaultItemToReady,
  stampVaultItemCompleted,
  toggleFavoriteQuote,
  updateMarsaPreferences,
  updateVaultItemStamp,
} from './marsaRepository';
import { MarsaAtmosphere } from './components/MarsaAtmosphere';
import { MarsaPoeticText } from './components/MarsaPoeticText';
import { ProceduralPoster } from './components/ProceduralPoster';
import { WaxSealLetterCard } from './components/WaxSealLetterCard';
import { VaultView } from './components/VaultView';
import { MemoryTicketShelf } from './components/MemoryTicketShelf';

const TranquilityCard = lazy(() =>
  import('./components/TranquilityCard').then((m) => ({ default: m.TranquilityCard }))
);
const OneSecPauseOverlay = lazy(() =>
  import('./components/OneSecPauseOverlay').then((m) => ({ default: m.OneSecPauseOverlay }))
);
const TwoCardDuelModal = lazy(() =>
  import('./components/TwoCardDuelModal').then((m) => ({ default: m.TwoCardDuelModal }))
);
const RestLicenseOverlay = lazy(() =>
  import('./components/RestLicenseOverlay').then((m) => ({ default: m.RestLicenseOverlay }))
);
const ReturnBridgeOverlay = lazy(() =>
  import('./components/ReturnBridgeOverlay').then((m) => ({ default: m.ReturnBridgeOverlay }))
);
const ProofMirrorView = lazy(() =>
  import('./components/ProofMirrorView').then((m) => ({ default: m.ProofMirrorView }))
);
const StartCapsuleView = lazy(() =>
  import('./components/StartCapsuleView').then((m) => ({ default: m.StartCapsuleView }))
);
const GoodDayLettersView = lazy(() =>
  import('./components/GoodDayLettersView').then((m) => ({ default: m.GoodDayLettersView }))
);
const QuotesVaultView = lazy(() =>
  import('./components/QuotesVaultView').then((m) => ({ default: m.QuotesVaultView }))
);

export interface MarsaSpaceProps {
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
}

type FocusView = null | 'tranquility' | 'proof_mirror' | 'start_capsule' | 'letters' | 'quotes_vault';
type MoodPillId = 'all' | MarsaMood;

const MOOD_PILLS: ReadonlyArray<{ id: MoodPillId; label: string }> = [
  { id: 'all', label: 'الكل' },
  { id: 'heavy_pressure', label: 'ضغط وثقل' },
  { id: 'comparison_guilt', label: 'مقارنة' },
  { id: 'lost_spark', label: 'أمل' },
  { id: 'just_unplug', label: 'سهرة وفصلان' },
];

interface CrossSpaceProofRows {
  milestones: ProofMilestoneRow[];
  financeProfile: ProofFinanceProfileRow | null;
  financeCommitments: ProofCommitmentRow[];
  financeWishlist: ProofWishlistRow[];
  prayerDailyLogs: ProofPrayerLogRow[];
  azkarLogs: ProofAzkarLogRow[];
  wirdLogs: ProofWirdLogRow[];
  quranLogs: ProofQuranLogRow[];
}

const EMPTY_PROOF_ROWS: CrossSpaceProofRows = {
  milestones: [],
  financeProfile: null,
  financeCommitments: [],
  financeWishlist: [],
  prayerDailyLogs: [],
  azkarLogs: [],
  wirdLogs: [],
  quranLogs: [],
};

export function MarsaSpace({ theme = 'dark', onToggleTheme }: MarsaSpaceProps) {
  const navigate = useNavigate();
  const todayStr = useMemo(() => getLocalDateString(), []);

  const [ready, setReady] = useState(false);
  const [prefs, setPrefs] = useState<MarsaPreferences>(() =>
    createEmptyMarsaPreferences()
  );
  const [vaultItems, setVaultItems] = useState<MarsaVaultItem[]>([]);
  const [letters, setLetters] = useState<MarsaGoodDayLetter[]>([]);
  const [restSessions, setRestSessions] = useState<MarsaRestSession[]>([]);
  const [tasks, setTasks] = useState<LifeTask[]>([]);
  const [plans, setPlans] = useState<GoalPlan[]>([]);
  const [proofRows, setProofRows] = useState<CrossSpaceProofRows>(EMPTY_PROOF_ROWS);

  const [selectedMood, setSelectedMood] = useState<MoodPillId>('all');
  const [heroOffset, setHeroOffset] = useState(0);
  const [heroTearing, setHeroTearing] = useState(false);
  const [focusView, setFocusView] = useState<FocusView>(null);
  const [revealFinanceAmounts, setRevealFinanceAmounts] = useState(false);
  const [pauseOpen, setPauseOpen] = useState(false);
  const [duelOpen, setDuelOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [capsuleSeed, setCapsuleSeed] = useState(() => Date.now());
  const [ribbonQuoteId, setRibbonQuoteId] = useState<string | null>(null);
  const [ribbonAnimKey, setRibbonAnimKey] = useState(0);

  const [restOpen, setRestOpen] = useState(false);
  const [pendingRestItem, setPendingRestItem] = useState<MarsaVaultItem | null>(null);
  const [returnOpen, setReturnOpen] = useState(false);

  const vaultSectionRef = useRef<HTMLElement | null>(null);
  const tearTimerRef = useRef<number | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    return () => {
      if (tearTimerRef.current !== null) window.clearTimeout(tearTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    void ensureMarsaInitialized(todayStr)
      .catch((err) => console.error('Failed to initialize Marsa:', err))
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, [todayStr]);

  useEffect(() => {
    const sub = liveQuery(async () => {
      const [p, v, l, r, t, pl, ms, fp, fc, fw, pd, az, wl, ql] =
        await Promise.all([
          db.marsaPreferences.get('default'),
          db.marsaVaultItems.toArray(),
          db.marsaGoodDayLetters.toArray(),
          db.marsaRestSessions.toArray(),
          db.tasks.toArray(),
          db.plans.toArray(),
          db.planMilestones.toArray(),
          db.financeProfile.get('default'),
          db.financeCommitments.toArray(),
          db.financeWishlist.toArray(),
          db.prayerDailyLogs.toArray(),
          db.azkarLogs.toArray(),
          db.wirdLogs.toArray(),
          db.quranLogs.toArray(),
        ]);
      return { p, v, l, r, t, pl, ms, fp, fc, fw, pd, az, wl, ql };
    }).subscribe({
      next: ({ p, v, l, r, t, pl, ms, fp, fc, fw, pd, az, wl, ql }) => {
        if (p) setPrefs(p);
        setVaultItems(v);
        setLetters(l);
        setRestSessions(r);
        setTasks(t);
        setPlans(pl);
        setProofRows({
          milestones: ms,
          financeProfile: fp ?? null,
          financeCommitments: fc,
          financeWishlist: fw,
          prayerDailyLogs: pd,
          azkarLogs: az,
          wirdLogs: wl,
          quranLogs: ql,
        });
      },
      error: (err) => console.error('Marsa liveQuery error:', err),
    });
    return () => sub.unsubscribe();
  }, []);

  const activeMoodForAtmosphere: MarsaMood | null =
    selectedMood === 'all' ? null : selectedMood;
  const atmosphereMood = getMarsaAtmosphereMood(activeMoodForAtmosphere);

  const activeRestSession = useMemo(() => {
    const active = restSessions.filter((s) => s.status === 'active');
    if (active.length === 0) return null;
    active.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    return active[0];
  }, [restSessions]);

  const linkedRestItem = useMemo(() => {
    if (!activeRestSession?.vaultItemId) return null;
    return vaultItems.find((i) => i.id === activeRestSession.vaultItemId) ?? null;
  }, [activeRestSession, vaultItems]);

  const readyVaultItems = useMemo(
    () => vaultItems.filter((i) => i.status === 'ready'),
    [vaultItems]
  );

  const completedVaultItems = useMemo(
    () =>
      vaultItems
        .filter((i) => i.status === 'completed')
        .sort((a, b) =>
          (b.completedAt || b.updatedAt).localeCompare(a.completedAt || a.updatedAt)
        ),
    [vaultItems]
  );

  const heroItem = useMemo(
    () => pickHeroVaultItem(vaultItems, activeMoodForAtmosphere, heroOffset),
    [vaultItems, activeMoodForAtmosphere, heroOffset]
  );

  const duelPreviewItems = useMemo(() => {
    if (readyVaultItems.length >= 2) return readyVaultItems.slice(0, 2);
    return readyVaultItems;
  }, [readyVaultItems]);

  const sealedLettersCount = useMemo(
    () => letters.filter((l) => l.isSealed).length,
    [letters]
  );

  const proofSnapshot = useMemo(
    () =>
      buildProofMirrorData(
        {
          plans,
          milestones: proofRows.milestones,
          tasks,
          financeProfile: proofRows.financeProfile,
          financeCommitments: proofRows.financeCommitments,
          financeWishlist: proofRows.financeWishlist,
          prayerDailyLogs: proofRows.prayerDailyLogs,
          azkarLogs: proofRows.azkarLogs,
          wirdLogs: proofRows.wirdLogs,
          quranLogs: proofRows.quranLogs,
        },
        { revealAmounts: revealFinanceAmounts }
      ),
    [plans, tasks, proofRows, revealFinanceAmounts]
  );

  const startCapsule = useMemo(
    () =>
      buildStartCapsuleData({
        whyIStarted: prefs.whyIStarted,
        activePlans: plans,
        letters,
        vaultItems,
        seed: capsuleSeed,
      }),
    [prefs.whyIStarted, plans, letters, vaultItems, capsuleSeed]
  );

  const heroLetter = useMemo(
    () => startCapsule.featuredLetter ?? letters[0] ?? null,
    [startCapsule.featuredLetter, letters]
  );

  const suggestedReturnTask = useMemo(
    () => pickSmallestOpenTaskForReturn(tasks, todayStr),
    [tasks, todayStr]
  );
  const activePlanHint = useMemo(
    () => plans.find((p) => p.status === 'active') ?? null,
    [plans]
  );

  const recentQuoteIds = prefs.recentQuoteIds ?? [];
  const favoriteQuoteIds = prefs.favoriteQuoteIds ?? [];
  const customQuotes = prefs.customQuotes ?? [];
  const activeQuoteMood = mapSpaceMoodToQuoteMood(selectedMood);

  const ribbonPool = useMemo(
    () => getQuotesPool(activeQuoteMood, customQuotes),
    [activeQuoteMood, customQuotes]
  );

  const ribbonQuote: MarsaQuoteItem | null = useMemo(() => {
    if (ribbonQuoteId) {
      const match = ribbonPool.find((q) => q.id === ribbonQuoteId);
      if (match) return match;
    }
    const initial = drawNextQuote(ribbonPool, recentQuoteIds, { seed: 42 });
    return initial.quote ?? ribbonPool[0] ?? null;
  }, [ribbonQuoteId, ribbonPool, recentQuoteIds]);

  const isRibbonFav = Boolean(
    ribbonQuote && favoriteQuoteIds.includes(ribbonQuote.id)
  );

  const handleDrawRibbonQuote = async () => {
    const result = drawNextQuote(ribbonPool, recentQuoteIds, {
      lastShownId: ribbonQuote?.id ?? null,
      seed: Date.now(),
    });
    if (!result.quote) return;
    setRibbonQuoteId(result.quote.id);
    setRibbonAnimKey((k) => k + 1);
    playMarsaCue('quoteDraw', prefs.soundEnabled);
    await recordQuoteDrawn(
      result.quote.id,
      result.deckReset ? ribbonPool.map((q) => q.id) : undefined
    );
    if (result.deckReset) {
      toast('خلصت اللفة كلها — بدأنا دورة جديدة بهدوء');
    }
  };

  const handleRecordQuoteDrawn = async (
    id: string,
    resetPoolIds?: readonly string[]
  ) => {
    await recordQuoteDrawn(id, resetPoolIds);
  };

  const handleToggleFavQuote = async (id: string) => {
    const saved = await toggleFavoriteQuote(id);
    toast(saved ? 'اتحفظت في مفضلتك' : 'اتشالت من المفضلة');
  };

  const isDimmed = restOpen || returnOpen;

  const handleSelectMoodPill = (mood: MoodPillId) => {
    setSelectedMood(mood);
    setHeroOffset(0);
    setRibbonQuoteId(null);
    setRibbonAnimKey((k) => k + 1);
    if (mood !== 'all') {
      void updateMarsaPreferences({ lastDoor: mood });
    }
  };

  const handleToggleSound = async () => {
    const next = !prefs.soundEnabled;
    await updateMarsaPreferences({ soundEnabled: next });
    toast(next ? 'الصوت الهادئ شغّال' : 'تم كتم الصوت');
  };

  const handleResetDemo = async () => {
    setMenuOpen(false);
    await seedMarsaDemoData(todayStr);
    setHeroOffset(0);
    toast('اتنزلت بيانات مِرسى الكاملة بهدوء (وحاجاتك الشخصية محفوظة)');
  };

  const handleClearDemo = async () => {
    setMenuOpen(false);
    await clearAllMarsaData();
    toast('مساحة فاضية وجاهزة لكلامك واختياراتك');
  };

  const handleOpenTicketRest = (item: MarsaVaultItem) => {
    setPendingRestItem(item);
    setRestOpen(true);
  };

  const handleHeroStart = () => {
    if (!heroItem || heroTearing) return;
    playMarsaCue('ticketTear', prefs.soundEnabled);
    triggerHaptic([12, 35, 16]);
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      handleOpenTicketRest(heroItem);
      return;
    }
    setHeroTearing(true);
    tearTimerRef.current = window.setTimeout(() => {
      setHeroTearing(false);
      handleOpenTicketRest(heroItem);
    }, 480);
  };

  const handleOpenFreeRest = () => {
    setPendingRestItem(null);
    setRestOpen(true);
  };

  const handleStartRestSession = async (
    durationMinutes: number,
    item?: MarsaVaultItem | null
  ) => {
    if (activeRestSession) {
      await completeRestSession(activeRestSession.id, 'ended_early');
    }
    await createRestSession(durationMinutes, {
      vaultItemId: item?.id ?? null,
      vaultItemTitle: item?.title ?? null,
    });
    setPendingRestItem(null);
    toast('بدأت رخصة الراحة… افصل براحتك');
  };

  const handleExtendRestSession = async (sessionId: string, extraMinutes: number) => {
    await extendRestSession(sessionId, extraMinutes);
    toast(`زودنا ${extraMinutes} دقيقة بوعي`);
  };

  const handleFinishRestSession = async (sessionId: string) => {
    await completeRestSession(sessionId, 'completed');
    setRestOpen(false);
    toast('بالهنا والراحة');
  };

  const handleStampAndFinish = async (
    sessionId: string,
    vaultItemId: string | null | undefined,
    stamp: MarsaMemoryStamp
  ) => {
    if (vaultItemId) {
      await stampVaultItemCompleted(vaultItemId, stamp);
    }
    await completeRestSession(sessionId, 'completed');
    setRestOpen(false);
    toast('اتختمت التذكرة واستقرت في رف الذكريات');
  };

  const handleReadyToReturn = async (sessionId: string) => {
    await completeRestSession(sessionId, 'completed');
    setRestOpen(false);
    setReturnOpen(true);
  };

  const handleCompleteReturnStep = async (task: LifeTask | null) => {
    if (task) await toggleTaskCompletion(task.id, todayStr);
    toast('خطوة هادية وصادقة — كفاية كده أو كمّل براحتك');
  };

  const handleDeferRestToTomorrow = async (excludeTaskId?: string | null) => {
    const deferred = await deferRemainingTodayTasksToTomorrow(todayStr, excludeTaskId);
    setReturnOpen(false);
    toast(
      deferred > 0
        ? `أجّلنا ${deferred} ${deferred === 1 ? 'مهمة' : 'مهام'} لبكرة بوعي… ارتاح الليلة`
        : 'اتقفل اليوم بوعي… بكرة بداية هادية'
    );
  };

  const handleOpenRandomLetter = async () => {
    const picked = pickRandomGoodDayLetter(letters, {
      preferSealed: true,
      seed: Date.now(),
    });
    if (!picked) {
      setFocusView('letters');
      return;
    }
    if (picked.isSealed) {
      playMarsaCue('envelopeOpen', prefs.soundEnabled);
      await openGoodDayLetter(picked.id);
    }
    setCapsuleSeed(Date.now());
    setFocusView('letters');
  };

  const ringClass = (match: MarsaMood) =>
    selectedMood === match
      ? 'ring-2 ring-[var(--marsa-mood-accent,var(--marsa-accent))] shadow-[0_20px_48px_-22px_var(--marsa-orb-core)]'
      : '';

  return (
    <div
      data-marsa-mood={atmosphereMood}
      className="relative min-h-[calc(100vh-4rem)] max-md:min-h-screen w-full transition-colors duration-[1200ms] ease-out"
      style={{ color: 'var(--marsa-ink)' }}
    >
      {/* Isolated Marsa Atmosphere (Film Grain + Breathing Mood Halos) */}
      <MarsaAtmosphere mood={atmosphereMood} />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-20 sm:pt-6">
        {/* Top Floating Glass Toolbar */}
        <header
          className={`flex items-center justify-between gap-2 mb-6 sm:mb-8 rounded-full px-2.5 sm:px-3.5 py-2 transition-opacity duration-700 ${
            isDimmed ? 'opacity-30 hover:opacity-100' : 'opacity-100'
          }`}
          style={{
            backgroundColor: 'var(--marsa-surface)',
            border: '1px solid var(--marsa-border-strong)',
            backdropFilter: 'blur(16px)',
          }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/spaces')}
              aria-label="العودة للمساحات"
              className="md:hidden min-w-10 min-h-10 rounded-full flex items-center justify-center cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--marsa-surface-soft)',
                color: 'var(--marsa-ink-secondary)',
              }}
            >
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setFocusView(null)}
              className="min-h-10 inline-flex items-center gap-2 rounded-full px-3 py-1.5 cursor-pointer transition-colors"
              style={{ color: 'var(--marsa-ink)' }}
            >
              <Anchor
                className="w-4 h-4 shrink-0"
                style={{ color: 'var(--marsa-mood-accent, var(--marsa-accent))' }}
                strokeWidth={1.85}
              />
              <span className="text-sm font-bold tracking-tight">مِرسى</span>
            </button>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar shrink-0">
            <button
              type="button"
              onClick={() => setPauseOpen(true)}
              className="min-h-10 shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 text-xs font-medium cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--marsa-surface-soft)',
                border: '1px solid var(--marsa-border)',
                color: 'var(--marsa-ink)',
              }}
            >
              <Pause className="w-3.5 h-3.5 opacity-80" strokeWidth={1.8} />
              <span>هسرح في الريلز</span>
            </button>

            <button
              type="button"
              onClick={handleOpenFreeRest}
              className="hidden sm:inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--marsa-surface-soft)',
                border: '1px solid var(--marsa-border)',
                color: 'var(--marsa-ink-secondary)',
              }}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>رخصة راحة</span>
            </button>

            <button
              type="button"
              onClick={() => setReturnOpen(true)}
              className="hidden sm:inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--marsa-surface-soft)',
                border: '1px solid var(--marsa-border)',
                color: 'var(--marsa-ink-secondary)',
              }}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>جسر الرجوع</span>
            </button>

            <button
              type="button"
              onClick={() => void handleToggleSound()}
              aria-pressed={prefs.soundEnabled}
              aria-label={prefs.soundEnabled ? 'كتم الصوت الهادئ' : 'تشغيل الصوت الهادئ'}
              className="min-w-10 min-h-10 shrink-0 rounded-full flex items-center justify-center cursor-pointer transition-colors"
              style={{
                backgroundColor: prefs.soundEnabled
                  ? 'var(--marsa-accent-soft)'
                  : 'var(--marsa-surface-soft)',
                border: '1px solid var(--marsa-border)',
                color: prefs.soundEnabled
                  ? 'var(--marsa-mood-accent, var(--marsa-accent))'
                  : 'var(--marsa-ink-muted)',
              }}
            >
              {prefs.soundEnabled ? (
                <Volume2 className="w-4 h-4" strokeWidth={1.7} />
              ) : (
                <VolumeX className="w-4 h-4" strokeWidth={1.7} />
              )}
            </button>

            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label="تبديل المظهر"
                className="md:hidden min-w-10 min-h-10 shrink-0 rounded-full flex items-center justify-center cursor-pointer"
                style={{
                  backgroundColor: 'var(--marsa-surface-soft)',
                  color: 'var(--marsa-ink-secondary)',
                }}
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4" strokeWidth={1.7} />
                ) : (
                  <Moon className="w-4 h-4" strokeWidth={1.7} />
                )}
              </button>
            )}

            <div ref={menuRef} className="relative shrink-0">
              <button
                type="button"
                aria-label="خيارات مساحة مِرسى"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((prev) => !prev)}
                className="min-w-10 min-h-10 shrink-0 rounded-full flex items-center justify-center cursor-pointer"
                style={{
                  backgroundColor: 'var(--marsa-surface-soft)',
                  border: '1px solid var(--marsa-border)',
                  color: 'var(--marsa-ink-secondary)',
                }}
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
              {menuOpen && (
                <div
                  dir="rtl"
                  role="menu"
                  className="absolute left-0 top-full mt-2 z-[130] w-56 rounded-2xl p-2 shadow-xl font-tajawal text-xs"
                  style={{
                    backgroundColor: 'var(--marsa-surface-elevated)',
                    border: '1px solid var(--marsa-border-strong)',
                    color: 'var(--marsa-ink)',
                  }}
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      handleOpenFreeRest();
                    }}
                    className="sm:hidden w-full min-h-11 flex items-center gap-2 rounded-xl px-3 py-2 text-right cursor-pointer"
                    style={{ color: 'var(--marsa-ink)' }}
                  >
                    <Clock className="w-3.5 h-3.5 opacity-75" />
                    <span>رخصة راحة</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setReturnOpen(true);
                    }}
                    className="sm:hidden w-full min-h-11 flex items-center gap-2 rounded-xl px-3 py-2 text-right cursor-pointer"
                    style={{ color: 'var(--marsa-ink)' }}
                  >
                    <ArrowLeft className="w-3.5 h-3.5 opacity-75" />
                    <span>جسر الرجوع</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleResetDemo()}
                    className="w-full min-h-11 flex items-center gap-2 rounded-xl px-3 py-2 text-right cursor-pointer hover:opacity-85"
                    style={{ color: 'var(--marsa-ink)' }}
                  >
                    <RotateCcw className="w-3.5 h-3.5 opacity-75" />
                    <span>إعادة البيانات التجريبية</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleClearDemo()}
                    className="w-full min-h-11 flex items-center gap-2 rounded-xl px-3 py-2 text-right cursor-pointer hover:opacity-85"
                    style={{ color: 'var(--marsa-ink-muted)' }}
                  >
                    <Trash2 className="w-3.5 h-3.5 opacity-75" />
                    <span>البدء بمساحة فارغة</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Active Rest License Banner (persists across refresh when minimized) */}
        {activeRestSession && !restOpen && (
          <button
            type="button"
            onClick={() => setRestOpen(true)}
            className="w-full mb-6 min-h-12 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 cursor-pointer"
            style={{
              backgroundColor: 'var(--marsa-accent-soft)',
              border: '1px solid var(--marsa-border-strong)',
              color: 'var(--marsa-ink)',
            }}
          >
            <span className="inline-flex items-center gap-2 text-xs font-semibold truncate">
              <Clock className="w-4 h-4 shrink-0" />
              <span className="truncate">
                رخصة راحة شغالة
                {activeRestSession.vaultItemTitle
                  ? ` · ${activeRestSession.vaultItemTitle}`
                  : ''}
              </span>
            </span>
            <span className="text-xs underline underline-offset-4 shrink-0">
              افتح الأفق
            </span>
          </button>
        )}

        {/* Main Content (Auto-Dims when Rest License or Return Bridge is open) */}
        <div
          className={`transition-opacity duration-700 ${
            isDimmed ? 'opacity-25 pointer-events-none' : 'opacity-100'
          }`}
        >
          {!ready ? (
            <div
              role="status"
              className="py-24 text-center text-sm"
              style={{ color: 'var(--marsa-ink-muted)' }}
            >
              لحظة هدوء…
            </div>
          ) : focusView !== null ? (
            /* Deep Focus Views */
            <div className="max-w-3xl mx-auto space-y-6">
              <button
                type="button"
                onClick={() => setFocusView(null)}
                className="min-h-11 inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--marsa-surface)',
                  border: '1px solid var(--marsa-border-strong)',
                  color: 'var(--marsa-ink)',
                  backdropFilter: 'blur(12px)',
                }}
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>رجوع إلى مِرسى</span>
              </button>

              <Suspense fallback={<div className="py-16 text-center text-sm" style={{ color: 'var(--marsa-ink-muted)' }}>لحظة هدوء…</div>}>
              {focusView === 'tranquility' && (
                <TranquilityCard
                  soundEnabled={prefs.soundEnabled}
                  recentQuoteIds={recentQuoteIds}
                  favoriteQuoteIds={favoriteQuoteIds}
                  customQuotes={customQuotes}
                  onRecordQuoteDrawn={handleRecordQuoteDrawn}
                  onToggleFavoriteQuote={handleToggleFavQuote}
                />
              )}

              {focusView === 'proof_mirror' && (
                <ProofMirrorView
                  snapshot={proofSnapshot}
                  sealedLettersCount={sealedLettersCount}
                  revealAmounts={revealFinanceAmounts}
                  onToggleRevealAmounts={() => setRevealFinanceAmounts((prev) => !prev)}
                  onOpenLetters={() => setFocusView('letters')}
                />
              )}

              {focusView === 'start_capsule' && (
                <StartCapsuleView
                  data={startCapsule}
                  rawWhyIStarted={prefs.whyIStarted ?? ''}
                  soundEnabled={prefs.soundEnabled}
                  recentQuoteIds={recentQuoteIds}
                  favoriteQuoteIds={favoriteQuoteIds}
                  customQuotes={customQuotes}
                  onRecordQuoteDrawn={handleRecordQuoteDrawn}
                  onToggleFavoriteQuote={handleToggleFavQuote}
                  onSaveWhyIStarted={async (text) => {
                    await updateMarsaPreferences({ whyIStarted: text || null });
                    toast('اتحفظ السطر بهدوء');
                  }}
                  onOpenLetter={async (id) => {
                    await openGoodDayLetter(id);
                  }}
                  onResealLetter={async (id) => {
                    await resealGoodDayLetter(id);
                    toast('اتختم تاني بهدوء');
                  }}
                  onOpenAllLetters={() => setFocusView('letters')}
                  onStartTicketRest={handleOpenTicketRest}
                  onOpenVault={() => {
                    setFocusView(null);
                    vaultSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
                  }}
                />
              )}

              {focusView === 'quotes_vault' && (
                <QuotesVaultView
                  recentQuoteIds={recentQuoteIds}
                  favoriteQuoteIds={favoriteQuoteIds}
                  customQuotes={customQuotes}
                  soundEnabled={prefs.soundEnabled}
                  initialMood={activeQuoteMood}
                />
              )}

              {focusView === 'letters' && (
                <GoodDayLettersView
                  letters={letters}
                  todayStr={todayStr}
                  soundEnabled={prefs.soundEnabled}
                  onBack={() => setFocusView(null)}
                />
              )}
              </Suspense>
            </div>
          ) : (
            /* Editorial / Apple TV Open Canvas */
            <div className="space-y-8 sm:space-y-10">
              {/* 1) Greeting + Mood Pills Bar */}
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div className="space-y-1">
                  <MarsaPoeticText className="text-2xl sm:text-3xl leading-snug">
                    <span style={{ color: 'var(--marsa-ink)' }}>
                      مساء الهدوء… مفيش مهام هنا.
                    </span>
                  </MarsaPoeticText>
                  <p className="text-xs sm:text-sm" style={{ color: 'var(--marsa-ink-muted)' }}>
                    اختار مود اللحظة وشوف الإضاءة والترشيحات بتتكيّف حواليك.
                  </p>
                </div>

                <div
                  role="tablist"
                  aria-label="مود الغرفة"
                  className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 shrink-0"
                >
                  {MOOD_PILLS.map((pill) => {
                    const active = selectedMood === pill.id;
                    return (
                      <button
                        key={pill.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => handleSelectMoodPill(pill.id)}
                        className="min-h-10 shrink-0 rounded-full px-4 text-xs font-semibold cursor-pointer transition-all"
                        style={{
                          backgroundColor: active
                            ? 'var(--marsa-accent)'
                            : 'var(--marsa-surface)',
                          border: `1px solid ${active ? 'transparent' : 'var(--marsa-border-strong)'}`,
                          color: active ? '#fffdf9' : 'var(--marsa-ink-secondary)',
                          backdropFilter: 'blur(12px)',
                        }}
                      >
                        {pill.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 1b) Sleek "رسالة اللحظة" Ribbon (synced with Mood Pill + Shuffle Deck) */}
              {ribbonQuote && (
                <section
                  aria-label="رسالة اللحظة"
                  className="rounded-[24px] px-5 py-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
                  style={{
                    backgroundColor: 'var(--marsa-surface)',
                    border: '1px solid var(--marsa-border-strong)',
                    backdropFilter: 'blur(14px)',
                  }}
                >
                  <div
                    key={`${ribbonQuote.id}-${ribbonAnimKey}`}
                    className="marsa-quote-enter min-w-0 flex-1 space-y-1"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="text-[10px] font-medium rounded-full px-2.5 py-0.5"
                        style={{
                          backgroundColor: 'var(--marsa-surface-soft)',
                          color: 'var(--marsa-ink-muted)',
                        }}
                      >
                        {ribbonQuote.isCustom
                          ? 'من إضافتك'
                          : `${MARSA_QUOTE_SOURCE_LABELS[ribbonQuote.sourceKind]}${
                              ribbonQuote.attribution ? ` · ${ribbonQuote.attribution}` : ''
                            }`}
                      </span>
                    </div>
                    <MarsaPoeticText as="p" className="text-[18px] sm:text-[20px] leading-relaxed">
                      <span style={{ color: 'var(--marsa-ink)' }}>{ribbonQuote.text}</span>
                    </MarsaPoeticText>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleDrawRibbonQuote()}
                      className="min-h-10 inline-flex items-center gap-1.5 rounded-full px-3.5 text-xs font-medium cursor-pointer transition-colors"
                      style={{
                        backgroundColor: 'var(--marsa-surface-soft)',
                        border: '1px solid var(--marsa-border)',
                        color: 'var(--marsa-ink)',
                      }}
                    >
                      <RefreshCw className="w-3.5 h-3.5 opacity-80" />
                      <span>معنى تاني</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        playMarsaCue('bookmarkToggle', prefs.soundEnabled);
                        void handleToggleFavQuote(ribbonQuote.id);
                      }}
                      aria-label={isRibbonFav ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}
                      className="min-w-10 min-h-10 rounded-full flex items-center justify-center cursor-pointer transition-colors"
                      style={{
                        backgroundColor: isRibbonFav
                          ? 'var(--marsa-accent-soft)'
                          : 'var(--marsa-surface-soft)',
                        border: '1px solid var(--marsa-border)',
                        color: isRibbonFav
                          ? 'var(--marsa-mood-accent, var(--marsa-accent))'
                          : 'var(--marsa-ink-muted)',
                      }}
                    >
                      <Bookmark className={`w-4 h-4 ${isRibbonFav ? 'fill-current' : ''}`} />
                    </button>

                    <button
                      type="button"
                      onClick={() => setFocusView('quotes_vault')}
                      className="min-h-10 inline-flex items-center gap-1.5 rounded-full px-3.5 text-xs font-medium cursor-pointer transition-colors"
                      style={{
                        backgroundColor: 'var(--marsa-accent-soft)',
                        border: '1px solid var(--marsa-border-strong)',
                        color: 'var(--marsa-ink)',
                      }}
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>افتح الخزنة</span>
                    </button>
                  </div>
                </section>
              )}

              {/* 2) Hero Stage (Above the Fold — Asymmetric 65% / 35%) */}
              <section
                aria-label="ترشيح الليلة وجواب اليوم"
                className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
              >
                {/* Hero Card (~65%) — Tonight's Pick */}
                <div className="lg:col-span-8">
                  {heroItem ? (
                    <ProceduralPoster
                      item={heroItem}
                      variant="banner"
                      className={`h-full min-h-[290px] sm:min-h-[340px] shadow-[0_24px_60px_-28px_rgba(0,0,0,0.62)] transition-all duration-500 ${
                        selectedMood === 'just_unplug' || selectedMood === 'lost_spark'
                          ? ringClass(selectedMood)
                          : ''
                      }`}
                    >
                      {/* Top Hero Badges + Swap */}
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className="inline-flex items-center rounded-full px-3 py-1 text-[11px] font-semibold"
                            style={{
                              backgroundColor: 'rgba(12, 14, 22, 0.56)',
                              border: '1px solid rgba(255, 240, 210, 0.28)',
                              color: '#fbf5e8',
                              backdropFilter: 'blur(8px)',
                            }}
                          >
                            {selectedMood === 'lost_spark' ? 'ترشيح أمل ومغامرة' : 'ترشيح الليلة'}
                          </span>
                          <span
                            className="text-[11px] px-2.5 py-1 rounded-full"
                            style={{
                              backgroundColor: 'rgba(12, 14, 22, 0.44)',
                              color: 'rgba(251, 245, 232, 0.9)',
                            }}
                          >
                            {MARSA_VAULT_KIND_LABELS[heroItem.kind]} · {MARSA_VAULT_DURATION_LABELS[heroItem.duration]}
                          </span>
                        </div>

                        {readyVaultItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setHeroOffset((n) => n + 1)}
                            aria-label="بدّل ترشيح الليلة"
                            className="min-w-10 min-h-10 rounded-full flex items-center justify-center cursor-pointer transition-transform active:rotate-90"
                            style={{
                              backgroundColor: 'rgba(12, 14, 22, 0.5)',
                              border: '1px solid rgba(255, 240, 210, 0.24)',
                              color: '#fbf5e8',
                              backdropFilter: 'blur(8px)',
                            }}
                          >
                            <RefreshCw className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {/* Bottom Hero Title, Tags, Note & CTAs */}
                      <div className="space-y-4">
                        <div className="space-y-2 max-w-2xl">
                          <h1
                            className="text-2xl sm:text-4xl font-extrabold leading-tight tracking-tight"
                            style={{ color: '#fffbf2' }}
                          >
                            {heroItem.title}
                          </h1>

                          <div className="flex items-center gap-1.5 flex-wrap text-[11px]" style={{ color: 'rgba(255, 250, 240, 0.86)' }}>
                            <span className="rounded-full px-2.5 py-0.5 bg-black/35">
                              {MARSA_VAULT_CONTEXT_LABELS[heroItem.context]}
                            </span>
                            <span className="rounded-full px-2.5 py-0.5 bg-black/35">
                              {MARSA_VAULT_MOOD_LABELS[heroItem.mood]}
                            </span>
                          </div>

                          {heroItem.note && (
                            <p
                              className="text-xs sm:text-sm leading-relaxed max-w-xl"
                              style={{ color: 'rgba(255, 250, 240, 0.9)' }}
                            >
                              {heroItem.note}
                            </p>
                          )}
                        </div>

                        <div
                          className={`flex items-center gap-2.5 flex-wrap ${
                            heroTearing ? 'marsa-ticket-stub-tearing' : ''
                          }`}
                        >
                          <button
                            type="button"
                            disabled={heroTearing}
                            onClick={handleHeroStart}
                            className="min-h-12 inline-flex items-center gap-2 rounded-2xl px-6 text-sm font-bold cursor-pointer transition-transform active:scale-[0.97]"
                            style={{
                              backgroundColor: '#f8f0e1',
                              color: '#181a24',
                            }}
                          >
                            <Play className="w-4 h-4 fill-current" />
                            <span>{heroTearing ? 'اتقطمت التذكرة…' : 'ابدأ السهرة'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setDuelOpen(true)}
                            className="min-h-12 inline-flex items-center gap-2 rounded-2xl px-5 text-sm font-semibold cursor-pointer transition-colors"
                            style={{
                              backgroundColor: 'rgba(12, 14, 22, 0.56)',
                              border: '1px solid rgba(255, 240, 210, 0.34)',
                              color: '#fffbf2',
                              backdropFilter: 'blur(8px)',
                            }}
                          >
                            <Shuffle className="w-4 h-4" />
                            <span>ده ولا ده؟</span>
                          </button>
                        </div>
                      </div>
                    </ProceduralPoster>
                  ) : (
                    <div
                      className="h-full min-h-[280px] rounded-[28px] p-8 flex flex-col items-center justify-center text-center gap-4"
                      style={{
                        backgroundColor: 'var(--marsa-surface)',
                        border: '1px dashed var(--marsa-border-strong)',
                      }}
                    >
                      <h1 className="text-2xl font-bold">خزنتك جاهزة لأول ترشيح</h1>
                      <p className="text-xs max-w-md" style={{ color: 'var(--marsa-ink-muted)' }}>
                        حمّل مجموعة الأمثلة السينمائية أو أضف فيلمك المفضل في ثواني.
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleResetDemo()}
                        className="min-h-11 rounded-full px-5 text-xs font-semibold cursor-pointer"
                        style={{ backgroundColor: 'var(--marsa-accent)', color: '#fffdf9' }}
                      >
                        حمّل بيانات تجريبية
                      </button>
                    </div>
                  )}
                </div>

                {/* Companion Card (~35%) — Tilted Wax-Seal Letter */}
                <div
                  className={`lg:col-span-4 flex flex-col justify-between gap-3 rounded-[28px] p-4 sm:p-5 transition-all duration-500 ${
                    selectedMood === 'comparison_guilt' || selectedMood === 'lost_spark'
                      ? ringClass(selectedMood)
                      : ''
                  }`}
                  style={{
                    background:
                      'linear-gradient(160deg, var(--marsa-door-spark) 0%, var(--marsa-surface) 70%)',
                    border: '1px solid var(--marsa-border-strong)',
                    backdropFilter: 'blur(14px)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 px-1">
                    <span className="text-xs font-semibold" style={{ color: 'var(--marsa-ink-secondary)' }}>
                      جواب من يوم حلو
                    </span>
                    <span className="text-[11px] tabular-nums" style={{ color: 'var(--marsa-ink-muted)' }}>
                      {sealedLettersCount} مختوم
                    </span>
                  </div>

                  <div className="transition-transform duration-300 lg:-rotate-1 hover:rotate-0">
                    {heroLetter ? (
                      <WaxSealLetterCard
                        letter={heroLetter}
                        soundEnabled={prefs.soundEnabled}
                        onOpenLetter={async (id) => {
                          await openGoodDayLetter(id);
                        }}
                        onResealLetter={async (id) => {
                          await resealGoodDayLetter(id);
                        }}
                      />
                    ) : (
                      <div
                        className="rounded-2xl p-6 text-center text-xs"
                        style={{
                          backgroundColor: 'var(--marsa-surface-soft)',
                          color: 'var(--marsa-ink-muted)',
                        }}
                      >
                        لسه مفيش جوابات مختومة.
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setFocusView('letters')}
                    className="min-h-10 w-full inline-flex items-center justify-center gap-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors"
                    style={{
                      backgroundColor: 'var(--marsa-surface-soft)',
                      border: '1px solid var(--marsa-border)',
                      color: 'var(--marsa-ink)',
                    }}
                  >
                    <Feather className="w-3.5 h-3.5" />
                    <span>كل الجوابات / اكتب جواب</span>
                  </button>
                </div>
              </section>

              {/* 3) "ليه بدأت؟" Editorial Strip */}
              <section
                aria-label="ليه بدأت"
                className={`rounded-[26px] px-5 py-5 sm:px-7 sm:py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all duration-500 ${
                  selectedMood === 'lost_spark' ? ringClass('lost_spark') : ''
                }`}
                style={{
                  background:
                    'linear-gradient(145deg, var(--marsa-door-spark) 0%, var(--marsa-surface) 60%)',
                  border: '1px solid var(--marsa-border-strong)',
                  backdropFilter: 'blur(14px)',
                }}
              >
                <div className="space-y-1 min-w-0">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium" style={{ color: 'var(--marsa-ink-muted)' }}>
                    <Sunrise className="w-3.5 h-3.5" />
                    <span>ليه بدأت؟</span>
                  </span>
                  <MarsaPoeticText className="text-lg sm:text-xl leading-relaxed">
                    <span style={{ color: 'var(--marsa-ink)' }}>{startCapsule.whyLine}</span>
                  </MarsaPoeticText>
                </div>

                <button
                  type="button"
                  onClick={() => setFocusView('start_capsule')}
                  className="min-h-11 shrink-0 inline-flex items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--marsa-surface-elevated)',
                    border: '1px solid var(--marsa-border-strong)',
                    color: 'var(--marsa-ink)',
                  }}
                >
                  <span>كبسولة البداية</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              </section>

              {/* 4) Open Bento Desk */}
              <section
                aria-label="أدوات الهدوء"
                className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
              >
                {/* Compact Interactive Tranquility + Ripple Beads */}
                <div
                  className={`lg:col-span-6 rounded-[28px] transition-all duration-500 ${
                    selectedMood === 'heavy_pressure' ? ringClass('heavy_pressure') : ''
                  }`}
                >
                  <TranquilityCard
                    soundEnabled={prefs.soundEnabled}
                    compact
                    recentQuoteIds={recentQuoteIds}
                    favoriteQuoteIds={favoriteQuoteIds}
                    customQuotes={customQuotes}
                    onRecordQuoteDrawn={handleRecordQuoteDrawn}
                    onToggleFavoriteQuote={handleToggleFavQuote}
                    onExpand={() => setFocusView('tranquility')}
                  />
                </div>

                {/* Right Bento Column */}
                <div className="lg:col-span-6 flex flex-col gap-5">
                  {/* Duel Preview Card */}
                  <div
                    className={`rounded-[28px] p-5 sm:p-6 flex items-center justify-between gap-4 transition-all duration-500 ${
                      selectedMood === 'just_unplug' ? ringClass('just_unplug') : ''
                    }`}
                    style={{
                      background:
                        'linear-gradient(150deg, var(--marsa-door-unplug) 0%, var(--marsa-surface) 65%)',
                      border: '1px solid var(--marsa-border-strong)',
                      backdropFilter: 'blur(14px)',
                    }}
                  >
                    <div className="space-y-3 min-w-0">
                      <div className="space-y-1">
                        <h2 className="text-lg font-bold" style={{ color: 'var(--marsa-ink)' }}>
                          محتار؟ ده ولا ده؟
                        </h2>
                        <p className="text-xs leading-relaxed" style={{ color: 'var(--marsa-ink-muted)' }}>
                          مباراة سريعة في جولتين تحسم السهرة من غير لف.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDuelOpen(true)}
                        className="min-h-10 inline-flex items-center gap-1.5 rounded-full px-4 text-xs font-semibold cursor-pointer"
                        style={{
                          backgroundColor: 'var(--marsa-accent)',
                          color: '#fffdf9',
                        }}
                      >
                        <Shuffle className="w-3.5 h-3.5" />
                        <span>ابدأ جولتين</span>
                      </button>
                    </div>

                    {/* Two overlapping mini tilted posters */}
                    <div className="relative w-32 h-24 shrink-0 hidden xs:block">
                      {duelPreviewItems[0] && (
                        <div className="absolute top-1 end-0 w-16 -rotate-6 shadow-lg">
                          <ProceduralPoster item={duelPreviewItems[0]} variant="mini" />
                        </div>
                      )}
                      {duelPreviewItems[1] && (
                        <div className="absolute top-0 start-2 w-16 rotate-6 shadow-lg">
                          <ProceduralPoster item={duelPreviewItems[1]} variant="mini" />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Sealed Letters Fan Card */}
                  <div
                    className={`rounded-[28px] p-5 sm:p-6 flex items-center justify-between gap-4 transition-all duration-500 ${
                      selectedMood === 'lost_spark' ? ringClass('lost_spark') : ''
                    }`}
                    style={{
                      background:
                        'linear-gradient(150deg, var(--marsa-door-spark) 0%, var(--marsa-surface) 65%)',
                      border: '1px solid var(--marsa-border-strong)',
                      backdropFilter: 'blur(14px)',
                    }}
                  >
                    <div className="space-y-3 min-w-0">
                      <div className="space-y-1">
                        <h2 className="text-lg font-bold" style={{ color: 'var(--marsa-ink)' }}>
                          مروحة الجوابات ({sealedLettersCount})
                        </h2>
                        <p className="text-xs leading-relaxed" style={{ color: 'var(--marsa-ink-muted)' }}>
                          افتح جواب عشوائي من يوم حلو يطمن قلبك.
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => void handleOpenRandomLetter()}
                          className="min-h-10 inline-flex items-center gap-1.5 rounded-full px-4 text-xs font-semibold cursor-pointer"
                          style={{
                            backgroundColor: 'var(--marsa-wax-seal)',
                            color: '#fffaf0',
                          }}
                        >
                          <Feather className="w-3.5 h-3.5" />
                          <span>افتح عشوائي</span>
                        </button>
                      </div>
                    </div>

                    {/* 3 Layered Mini Wax-Seal Envelopes */}
                    <div className="relative w-28 h-20 shrink-0 hidden xs:block" aria-hidden="true">
                      <span
                        className="block absolute inset-x-1 top-2 h-14 rounded-xl -rotate-6 border"
                        style={{
                          backgroundColor: 'var(--marsa-envelope-bg)',
                          borderColor: 'var(--marsa-border-strong)',
                        }}
                      />
                      <span
                        className="block absolute inset-x-1 top-1 h-14 rounded-xl rotate-3 border"
                        style={{
                          backgroundColor: 'var(--marsa-envelope-flap)',
                          borderColor: 'var(--marsa-border-strong)',
                        }}
                      />
                      <span
                        className="block absolute inset-x-1 top-3 h-14 rounded-xl border flex items-center justify-center shadow-md"
                        style={{
                          backgroundColor: 'var(--marsa-envelope-bg)',
                          borderColor: 'var(--marsa-border-strong)',
                        }}
                      >
                        <span
                          className="w-5 h-5 rounded-full"
                          style={{
                            background:
                              'radial-gradient(circle at 35% 30%, var(--marsa-wax-seal-highlight) 0%, var(--marsa-wax-seal) 70%)',
                          }}
                        />
                      </span>
                    </div>
                  </div>

                  {/* Proof Mirror Glass Strip */}
                  <div
                    className={`rounded-[28px] p-5 sm:p-6 space-y-4 transition-all duration-500 ${
                      selectedMood === 'comparison_guilt' ? ringClass('comparison_guilt') : ''
                    }`}
                    style={{
                      background:
                        'linear-gradient(150deg, var(--marsa-door-comparison) 0%, var(--marsa-surface) 65%)',
                      border: '1px solid var(--marsa-border-strong)',
                      backdropFilter: 'blur(14px)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Compass className="w-4 h-4" style={{ color: 'var(--marsa-mood-accent, var(--marsa-accent))' }} />
                        <h2 className="text-sm font-bold" style={{ color: 'var(--marsa-ink)' }}>
                          مرآة الإثبات
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setFocusView('proof_mirror')}
                        className="min-h-9 inline-flex items-center gap-1 rounded-full px-3 text-[11px] font-medium cursor-pointer"
                        style={{
                          backgroundColor: 'var(--marsa-surface-soft)',
                          border: '1px solid var(--marsa-border)',
                          color: 'var(--marsa-ink)',
                        }}
                      >
                        <Maximize2 className="w-3 h-3" />
                        <span>افتح المرآة</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div
                        className="rounded-2xl p-3 text-center space-y-0.5"
                        style={{
                          backgroundColor: 'var(--marsa-surface-soft)',
                          border: '1px solid var(--marsa-border)',
                        }}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 mx-auto opacity-75" />
                        <div className="text-base font-bold tabular-nums">
                          {proofSnapshot.plans.totalCompletedCount}
                        </div>
                        <div className="text-[10px]" style={{ color: 'var(--marsa-ink-muted)' }}>
                          خطوة منجزة
                        </div>
                      </div>

                      <div
                        className="rounded-2xl p-3 text-center space-y-0.5"
                        style={{
                          backgroundColor: 'var(--marsa-surface-soft)',
                          border: '1px solid var(--marsa-border)',
                        }}
                      >
                        <Wallet className="w-3.5 h-3.5 mx-auto opacity-75" />
                        <div className="text-base font-bold tabular-nums">
                          {proofSnapshot.finance.paidCyclesTotal + proofSnapshot.finance.skippedWishlistCount}
                        </div>
                        <div className="text-[10px]" style={{ color: 'var(--marsa-ink-muted)' }}>
                          قرار واعي
                        </div>
                      </div>

                      <div
                        className="rounded-2xl p-3 text-center space-y-0.5"
                        style={{
                          backgroundColor: 'var(--marsa-surface-soft)',
                          border: '1px solid var(--marsa-border)',
                        }}
                      >
                        <Heart className="w-3.5 h-3.5 mx-auto opacity-75" />
                        <div className="text-base font-bold tabular-nums">
                          {proofSnapshot.worship.steadyDaysCount}
                        </div>
                        <div className="text-[10px]" style={{ color: 'var(--marsa-ink-muted)' }}>
                          يوم ثبات
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* 5) Open Vault Poster Grid */}
              <section ref={vaultSectionRef} aria-label="خزنة الفصلان">
                <VaultView
                  items={vaultItems}
                  mood={atmosphereMood}
                  soundEnabled={prefs.soundEnabled}
                  hideShelfTab
                  onStartTicketRest={handleOpenTicketRest}
                  onOpenFreeRest={handleOpenFreeRest}
                  onLoadDemo={handleResetDemo}
                />
              </section>

              {/* 6) Always-Visible Memory Ticket Shelf */}
              <section aria-label="رف الذكريات" className="space-y-3 pt-2">
                <div className="flex items-center justify-between gap-2 px-1">
                  <div>
                    <h2 className="text-xl font-bold" style={{ color: 'var(--marsa-ink)' }}>
                      رف الذكريات
                    </h2>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--marsa-ink-muted)' }}>
                      تذاكرك المقطوعة بأختام إحساسها — اضغط على أي تذكرة لتعديل الختم أو إرجاعها.
                    </p>
                  </div>
                  <span className="text-xs tabular-nums" style={{ color: 'var(--marsa-ink-muted)' }}>
                    {completedVaultItems.length} تذكرة
                  </span>
                </div>

                <MemoryTicketShelf
                  items={completedVaultItems}
                  soundEnabled={prefs.soundEnabled}
                  onChangeStamp={async (id, stamp) => {
                    await updateVaultItemStamp(id, stamp);
                    toast('تم تحديث ختم الذكرى');
                  }}
                  onReturnToReady={async (id) => {
                    await returnVaultItemToReady(id);
                    toast('رجّعناه لـ «جاهز للفصلان»');
                  }}
                />
              </section>

              {prefs.isDemoMode && (
                <p
                  className="text-center text-[11px] pt-2"
                  style={{ color: 'var(--marsa-ink-muted)' }}
                >
                  تتصفح حالياً مجموعة تجريبية غنية · تقدر تعيد ضبطها أو تبدأ بمساحة فارغة من قائمة ⋯ فوق.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Overlays */}
      {pauseOpen && (
        <Suspense fallback={null}>
          <OneSecPauseOverlay
            open={pauseOpen}
            mood={atmosphereMood}
            onClose={() => setPauseOpen(false)}
            onChooseVault={() => {
              setPauseOpen(false);
              setFocusView(null);
              window.setTimeout(
                () => vaultSectionRef.current?.scrollIntoView({ behavior: 'smooth' }),
                60
              );
            }}
            onChooseDuel={() => {
              setPauseOpen(false);
              setDuelOpen(true);
            }}
          />
        </Suspense>
      )}

      {duelOpen && (
        <Suspense fallback={null}>
          <TwoCardDuelModal
            open={duelOpen}
            mood={atmosphereMood}
            items={readyVaultItems}
            soundEnabled={prefs.soundEnabled}
            onClose={() => setDuelOpen(false)}
            onStartWinner={(winner) => {
              setDuelOpen(false);
              handleOpenTicketRest(winner);
            }}
          />
        </Suspense>
      )}

      {restOpen && (
        <Suspense fallback={null}>
          <RestLicenseOverlay
            open={restOpen}
            mood={atmosphereMood}
            activeSession={activeRestSession}
            pendingItem={pendingRestItem}
            linkedItem={linkedRestItem}
            soundEnabled={prefs.soundEnabled}
            onClose={() => {
              setRestOpen(false);
              setPendingRestItem(null);
            }}
            onStartSession={handleStartRestSession}
            onExtendSession={handleExtendRestSession}
            onFinishSession={handleFinishRestSession}
            onStampAndFinish={handleStampAndFinish}
            onReadyToReturn={handleReadyToReturn}
          />
        </Suspense>
      )}

      {returnOpen && (
        <Suspense fallback={null}>
          <ReturnBridgeOverlay
            open={returnOpen}
            mood={atmosphereMood}
            whyIStarted={prefs.whyIStarted ?? ''}
            customStepTitle={prefs.returnStepTitle ?? ''}
            suggestedTask={suggestedReturnTask}
            activePlanHint={activePlanHint}
            todayStr={todayStr}
            onClose={() => setReturnOpen(false)}
            onSaveWhyIStarted={async (text) => {
              await updateMarsaPreferences({ whyIStarted: text || null });
              toast('اتحفظ السطر بهدوء');
            }}
            onSaveCustomStep={async (title) => {
              await updateMarsaPreferences({ returnStepTitle: title || null });
              toast('اتحفظت خطوة الرجوع');
            }}
            onCompleteStep={handleCompleteReturnStep}
            onDeferRestToTomorrow={handleDeferRestToTomorrow}
          />
        </Suspense>
      )}
    </div>
  );
}
