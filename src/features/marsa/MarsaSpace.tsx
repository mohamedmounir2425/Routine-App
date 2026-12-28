import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { liveQuery } from 'dexie';
import {
  Anchor,
  ArrowLeft,
  ArrowRight,
  Clock,
  Compass,
  Film,
  Moon,
  MoreHorizontal,
  Pause,
  RotateCcw,
  Sun,
  Sunrise,
  Trash2,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import { Popover } from 'antd';
import { toast } from 'sonner';
import { db } from '../../db/database';
import { toggleTaskCompletion } from '../../db/taskQueries';
import type { GoalPlan, LifeTask } from '../../types';
import { getLocalDateString } from '../../utils/dateUtils';
import {
  MARSA_DOORS,
  createEmptyMarsaPreferences,
  getMarsaAtmosphereMood,
  pickAdventureHopeSuggestion,
  pickSmallestOpenTaskForReturn,
  type MarsaDoorConfig,
  type MarsaGoodDayLetter,
  type MarsaMemoryStamp,
  type MarsaMood,
  type MarsaPreferences,
  type MarsaRestSession,
  type MarsaVaultItem,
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
  stampVaultItemCompleted,
  updateMarsaPreferences,
} from './marsaRepository';
import { MarsaAtmosphere } from './components/MarsaAtmosphere';
import { TranquilityCard } from './components/TranquilityCard';
import { OneSecPauseOverlay } from './components/OneSecPauseOverlay';
import { MarsaPoeticText } from './components/MarsaPoeticText';
import { VaultView } from './components/VaultView';
import { CinemaTicketCard } from './components/CinemaTicketCard';
import { RestLicenseOverlay } from './components/RestLicenseOverlay';
import { ReturnBridgeOverlay } from './components/ReturnBridgeOverlay';

export interface MarsaSpaceProps {
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
}

const DOOR_TINT_VAR: Record<MarsaMood, string> = {
  heavy_pressure: 'var(--marsa-door-pressure)',
  comparison_guilt: 'var(--marsa-door-comparison)',
  lost_spark: 'var(--marsa-door-spark)',
  just_unplug: 'var(--marsa-door-unplug)',
};

function DoorIcon({ iconKey }: { iconKey: MarsaDoorConfig['iconKey'] }) {
  switch (iconKey) {
    case 'waves':
      return <Waves className="w-5 h-5" strokeWidth={1.65} />;
    case 'compass':
      return <Compass className="w-5 h-5" strokeWidth={1.65} />;
    case 'sunrise':
      return <Sunrise className="w-5 h-5" strokeWidth={1.65} />;
    case 'film':
      return <Film className="w-5 h-5" strokeWidth={1.65} />;
  }
}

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

  const [activeDoor, setActiveDoor] = useState<MarsaMood | null>(null);
  const [openDuelOnVault, setOpenDuelOnVault] = useState(false);
  const [pauseOpen, setPauseOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Batch 2 Overlays: Rest License & Return Bridge
  const [restOpen, setRestOpen] = useState(false);
  const [pendingRestItem, setPendingRestItem] = useState<MarsaVaultItem | null>(null);
  const [returnOpen, setReturnOpen] = useState(false);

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
      const [p, v, l, r, t, pl] = await Promise.all([
        db.marsaPreferences.get('default'),
        db.marsaVaultItems.toArray(),
        db.marsaGoodDayLetters.toArray(),
        db.marsaRestSessions.toArray(),
        db.tasks.toArray(),
        db.plans.toArray(),
      ]);
      return { p, v, l, r, t, pl };
    }).subscribe({
      next: ({ p, v, l, r, t, pl }) => {
        if (p) setPrefs(p);
        setVaultItems(v);
        setLetters(l);
        setRestSessions(r);
        setTasks(t);
        setPlans(pl);
      },
      error: (err) => console.error('Marsa liveQuery error:', err),
    });
    return () => sub.unsubscribe();
  }, []);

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

  const atmosphereMood = getMarsaAtmosphereMood(activeDoor);

  const sealedLettersCount = useMemo(
    () => letters.filter((l) => l.isSealed).length,
    [letters]
  );
  const readyVaultCount = useMemo(
    () => vaultItems.filter((i) => i.status === 'ready').length,
    [vaultItems]
  );
  const adventureSuggestion = useMemo(
    () => pickAdventureHopeSuggestion(vaultItems),
    [vaultItems]
  );
  const suggestedReturnTask = useMemo(
    () => pickSmallestOpenTaskForReturn(tasks, todayStr),
    [tasks, todayStr]
  );
  const activePlanHint = useMemo(
    () => plans.find((p) => p.status === 'active') ?? null,
    [plans]
  );

  const isDimmed = restOpen || returnOpen;

  const handleSelectDoor = (mood: MarsaMood) => {
    setActiveDoor(mood);
    void updateMarsaPreferences({ lastDoor: mood });
  };

  const handleToggleSound = async () => {
    const next = !prefs.soundEnabled;
    await updateMarsaPreferences({ soundEnabled: next });
    toast(
      next
        ? 'تم تجهيز الصوت الهادئ (تشتغل طبقة Web Audio في الدفعة ٣)'
        : 'تم كتم الصوت'
    );
  };

  const handleResetDemo = async () => {
    setMenuOpen(false);
    await seedMarsaDemoData(todayStr);
    toast('رجعنا بيانات مِرسى التجريبية بهدوء');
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
    if (task) {
      await toggleTaskCompletion(task.id, todayStr);
    }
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

  const activeDoorConfig = activeDoor
    ? MARSA_DOORS.find((d) => d.id === activeDoor) ?? null
    : null;

  return (
    <div
      data-marsa-mood={atmosphereMood}
      className="relative min-h-[calc(100vh-4rem)] max-md:min-h-screen w-full transition-colors duration-[1200ms] ease-out"
      style={{ color: 'var(--marsa-ink)' }}
    >
      {/* Isolated Marsa Atmosphere (Film Grain + Breathing Mood Halos) */}
      <MarsaAtmosphere mood={atmosphereMood} />

      <div className="relative z-10 max-w-3xl mx-auto px-4 sm:px-6 pt-4 pb-16 sm:pt-6">
        {/* Quiet Header (Auto-Dims during Rest License or Return Bridge) */}
        <header
          className={`flex items-center justify-between gap-2 mb-7 sm:mb-10 transition-opacity duration-700 ${
            isDimmed ? 'opacity-30 hover:opacity-100' : 'opacity-100'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/spaces')}
              aria-label="العودة للمساحات"
              className="md:hidden min-w-11 min-h-11 rounded-full flex items-center justify-center cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--marsa-surface)',
                border: '1px solid var(--marsa-border)',
                color: 'var(--marsa-ink-secondary)',
              }}
            >
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setActiveDoor(null)}
              className="min-h-11 inline-flex items-center gap-2 rounded-full px-3.5 py-2 cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--marsa-surface)',
                border: '1px solid var(--marsa-border)',
                color: 'var(--marsa-ink)',
                backdropFilter: 'blur(12px)',
              }}
            >
              <Anchor
                className="w-4 h-4 shrink-0"
                style={{ color: 'var(--marsa-mood-accent, var(--marsa-accent))' }}
                strokeWidth={1.75}
              />
              <span className="text-sm font-bold tracking-tight">مِرسى</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* One Sec Pause Trigger */}
            <button
              type="button"
              onClick={() => setPauseOpen(true)}
              className="min-h-11 inline-flex items-center gap-1.5 rounded-full px-3 sm:px-4 py-2 text-xs font-medium cursor-pointer transition-all active:scale-[0.98]"
              style={{
                backgroundColor: 'var(--marsa-surface)',
                border: '1px solid var(--marsa-border)',
                color: 'var(--marsa-ink)',
                backdropFilter: 'blur(12px)',
              }}
            >
              <Pause className="w-3.5 h-3.5 opacity-80" strokeWidth={1.8} />
              <span>هسرح في الريلز</span>
            </button>

            {/* Ambient Sound Toggle (OFF by default — ready for Batch 3 Web Audio) */}
            <button
              type="button"
              onClick={() => void handleToggleSound()}
              aria-pressed={prefs.soundEnabled}
              aria-label={
                prefs.soundEnabled
                  ? 'كتم الصوت الهادئ'
                  : 'تجهيز الصوت الهادئ (مُعطّل افتراضياً)'
              }
              title={
                prefs.soundEnabled
                  ? 'الصوت مهيّأ (يتفعل في الدفعة ٣)'
                  : 'كتم الصوت الهادئ'
              }
              className="min-w-11 min-h-11 rounded-full flex items-center justify-center cursor-pointer transition-colors"
              style={{
                backgroundColor: prefs.soundEnabled
                  ? 'var(--marsa-accent-soft)'
                  : 'var(--marsa-surface)',
                border: '1px solid var(--marsa-border)',
                color: prefs.soundEnabled
                  ? 'var(--marsa-mood-accent, var(--marsa-accent))'
                  : 'var(--marsa-ink-muted)',
                backdropFilter: 'blur(12px)',
              }}
            >
              {prefs.soundEnabled ? (
                <Volume2 className="w-4 h-4" strokeWidth={1.7} />
              ) : (
                <VolumeX className="w-4 h-4" strokeWidth={1.7} />
              )}
            </button>

            {/* Mobile Theme Toggle */}
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label="تبديل المظهر"
                className="md:hidden min-w-11 min-h-11 rounded-full flex items-center justify-center cursor-pointer transition-colors"
                style={{
                  backgroundColor: 'var(--marsa-surface)',
                  border: '1px solid var(--marsa-border)',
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

            {/* Quiet Demo / Data Menu */}
            <Popover
              open={menuOpen}
              onOpenChange={setMenuOpen}
              trigger="click"
              placement="bottomLeft"
              arrow={false}
              zIndex={130}
              styles={{
                container: {
                  padding: 0,
                  background: 'transparent',
                  boxShadow: 'none',
                },
              }}
              content={
                <div
                  dir="rtl"
                  className="w-56 rounded-2xl p-2 shadow-xl font-['Tajawal'] text-xs"
                  style={{
                    backgroundColor: 'var(--marsa-surface-elevated)',
                    border: '1px solid var(--marsa-border-strong)',
                    color: 'var(--marsa-ink)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => void handleResetDemo()}
                    className="w-full min-h-11 flex items-center gap-2 rounded-xl px-3 py-2 text-right cursor-pointer transition-colors hover:opacity-85"
                    style={{ color: 'var(--marsa-ink)' }}
                  >
                    <RotateCcw className="w-3.5 h-3.5 opacity-75" />
                    <span>إعادة البيانات التجريبية</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleClearDemo()}
                    className="w-full min-h-11 flex items-center gap-2 rounded-xl px-3 py-2 text-right cursor-pointer transition-colors hover:opacity-85"
                    style={{ color: 'var(--marsa-ink-muted)' }}
                  >
                    <Trash2 className="w-3.5 h-3.5 opacity-75" />
                    <span>البدء بمساحة فارغة</span>
                  </button>
                </div>
              }
            >
              <button
                type="button"
                aria-label="خيارات مساحة مِرسى"
                className="min-w-11 min-h-11 rounded-full flex items-center justify-center cursor-pointer transition-colors"
                style={{
                  backgroundColor: 'var(--marsa-surface)',
                  border: '1px solid var(--marsa-border)',
                  color: 'var(--marsa-ink-secondary)',
                  backdropFilter: 'blur(12px)',
                }}
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
            </Popover>
          </div>
        </header>

        {/* Active Rest License Banner (survives refreshes when minimized) */}
        {activeRestSession && !restOpen && (
          <button
            type="button"
            onClick={() => setRestOpen(true)}
            className="w-full mb-6 min-h-12 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 cursor-pointer transition-all"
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

        {/* Main Content (Auto-Dims when Rest License / Return Bridge is open) */}
        <div
          className={`transition-opacity duration-700 ${
            isDimmed ? 'opacity-25 pointer-events-none' : 'opacity-100'
          }`}
        >
          {!ready ? (
            <div
              role="status"
              className="py-20 text-center text-sm"
              style={{ color: 'var(--marsa-ink-muted)' }}
            >
              لحظة هدوء…
            </div>
          ) : activeDoor === null ? (
            /* Entry Portal — 4 Warm Clear Doors */
            <div className="space-y-8 sm:space-y-9">
              <div className="text-center max-w-lg mx-auto pt-1 sm:pt-4">
                <h1
                  className="text-2xl sm:text-4xl font-bold leading-snug tracking-tight"
                  style={{ color: 'var(--marsa-ink)' }}
                >
                  إيه اللي مقلّك أو فاصلك النهاردة؟
                </h1>
                <p
                  className="mt-3 text-sm leading-relaxed"
                  style={{ color: 'var(--marsa-ink-muted)' }}
                >
                  مفيش مهام هنا ولا ضغط. اختار الباب الأقرب لحالتك دلوقتي.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {MARSA_DOORS.map((door) => {
                  const statusChip =
                    door.id === 'just_unplug'
                      ? `${readyVaultCount} جاهز`
                      : door.id === 'lost_spark'
                        ? `${sealedLettersCount} جواب`
                        : door.id === 'heavy_pressure'
                          ? 'جاهز'
                          : 'قريباً';

                  return (
                    <button
                      key={door.id}
                      type="button"
                      onClick={() => handleSelectDoor(door.id)}
                      className="group min-h-[146px] sm:min-h-[164px] w-full rounded-[28px] p-5 sm:p-6 text-start flex flex-col justify-between gap-4 cursor-pointer transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.985] focus:outline-none focus-visible:ring-2 shadow-[0_14px_34px_-22px_rgba(0,0,0,0.45)]"
                      style={{
                        background: `linear-gradient(155deg, ${DOOR_TINT_VAR[door.id]} 0%, var(--marsa-surface) 74%)`,
                        border: '1px solid var(--marsa-border-strong)',
                        backdropFilter: 'blur(16px)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span
                          className="w-11 h-11 rounded-2xl flex items-center justify-center transition-transform duration-300 group-hover:scale-105"
                          style={{
                            backgroundColor: 'var(--marsa-surface-elevated)',
                            border: '1px solid var(--marsa-border-strong)',
                            color: 'var(--marsa-ink)',
                          }}
                        >
                          <DoorIcon iconKey={door.iconKey} />
                        </span>

                        <span
                          className="text-[11px] font-medium px-2.5 py-1 rounded-full tabular-nums"
                          style={{
                            backgroundColor: 'var(--marsa-surface-soft)',
                            border: '1px solid var(--marsa-border)',
                            color: 'var(--marsa-ink-secondary)',
                          }}
                        >
                          {statusChip}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <div
                          className="text-base sm:text-lg font-bold leading-snug"
                          style={{ color: 'var(--marsa-ink)' }}
                        >
                          {door.label}
                        </div>
                        <p
                          className="text-xs leading-relaxed"
                          style={{ color: 'var(--marsa-ink-secondary)' }}
                        >
                          {door.hint}
                        </p>
                      </div>

                      <div
                        className="flex items-center justify-between pt-2 border-t border-dashed text-[11px] font-medium"
                        style={{
                          borderColor: 'var(--marsa-border)',
                          color: 'var(--marsa-ink-muted)',
                        }}
                      >
                        <span>{door.roomTitle}</span>
                        <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Quiet direct shortcuts for Rest License & Return Bridge */}
              <div className="flex items-center justify-center gap-2.5 flex-wrap pt-1">
                <button
                  type="button"
                  onClick={handleOpenFreeRest}
                  className="min-h-11 inline-flex items-center gap-1.5 rounded-full px-4 text-xs font-medium cursor-pointer transition-colors"
                  style={{
                    backgroundColor: 'var(--marsa-surface)',
                    border: '1px solid var(--marsa-border-strong)',
                    color: 'var(--marsa-ink-secondary)',
                  }}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>رخصة راحة حرة</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReturnOpen(true)}
                  className="min-h-11 inline-flex items-center gap-1.5 rounded-full px-4 text-xs font-medium cursor-pointer transition-colors"
                  style={{
                    backgroundColor: 'var(--marsa-surface)',
                    border: '1px solid var(--marsa-border-strong)',
                    color: 'var(--marsa-ink-secondary)',
                  }}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>جسر الرجوع (١٠ دقايق)</span>
                </button>
              </div>

              {prefs.isDemoMode && (
                <p
                  className="text-center text-[11px]"
                  style={{ color: 'var(--marsa-ink-muted)' }}
                >
                  معروض حالياً ببيانات تجريبية هادية · تقدر تمسحها أو ترجعها من القائمة فوق.
                </p>
              )}
            </div>
          ) : (
            /* Inside a Chosen Door Room */
            <div className="space-y-6">
              {/* Calm Door Switcher */}
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={() => setActiveDoor(null)}
                  className="min-h-11 inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium cursor-pointer transition-colors"
                  style={{
                    backgroundColor: 'var(--marsa-surface)',
                    border: '1px solid var(--marsa-border)',
                    color: 'var(--marsa-ink-secondary)',
                    backdropFilter: 'blur(12px)',
                  }}
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>الرجوع للأبواب</span>
                </button>

                {activeDoorConfig && (
                  <div className="text-end text-xs font-medium" style={{ color: 'var(--marsa-ink-muted)' }}>
                    {activeDoorConfig.label}
                  </div>
                )}
              </div>

              {/* Door 1: Heavy Pressure -> Tranquility Card + Ripple Beads */}
              {activeDoor === 'heavy_pressure' && <TranquilityCard />}

              {/* Door 2: Comparison / Guilt -> Proof Mirror Placeholder (Batch 3) */}
              {activeDoor === 'comparison_guilt' && (
                <section
                  className="rounded-[28px] p-7 sm:p-10 text-center space-y-4"
                  style={{
                    background:
                      'linear-gradient(155deg, var(--marsa-door-comparison) 0%, var(--marsa-surface) 70%)',
                    border: '1px solid var(--marsa-border-strong)',
                    backdropFilter: 'blur(14px)',
                  }}
                >
                  <div
                    className="mx-auto w-14 h-14 rounded-2xl flex items-center justify-center"
                    style={{
                      backgroundColor: 'var(--marsa-surface-soft)',
                      border: '1px solid var(--marsa-border)',
                      color: 'var(--marsa-mood-accent, var(--marsa-accent))',
                    }}
                  >
                    <Compass className="w-6 h-6" strokeWidth={1.6} />
                  </div>

                  <h2 className="text-xl sm:text-2xl font-bold" style={{ color: 'var(--marsa-ink)' }}>
                    مرآة الإثبات
                  </h2>
                  <p
                    className="text-sm max-w-md mx-auto leading-relaxed"
                    style={{ color: 'var(--marsa-ink-secondary)' }}
                  >
                    بتهدّي صوت المقارنة وبتجمع لك أدلة حقيقية من خطواتك السابقة من غير أرقام تضايقك.
                  </p>

                  <span
                    className="inline-flex items-center rounded-full px-3.5 py-1.5 text-xs font-medium"
                    style={{
                      backgroundColor: 'var(--marsa-surface-soft)',
                      border: '1px solid var(--marsa-border)',
                      color: 'var(--marsa-ink-muted)',
                    }}
                  >
                    تتفعل بالكامل في الدفعة ٣
                  </span>
                </section>
              )}

              {/* Door 3: Lost Spark -> Start Capsule Preview + 1 Ready Adventure/Hope Ticket */}
              {activeDoor === 'lost_spark' && (
                <div className="space-y-5">
                  <section
                    className="rounded-[28px] p-7 sm:p-9 text-center space-y-5"
                    style={{
                      background:
                        'linear-gradient(155deg, var(--marsa-door-spark) 0%, var(--marsa-surface) 70%)',
                      border: '1px solid var(--marsa-border-strong)',
                      backdropFilter: 'blur(14px)',
                    }}
                  >
                    <div
                      className="mx-auto w-14 h-14 rounded-2xl flex items-center justify-center"
                      style={{
                        backgroundColor: 'var(--marsa-surface-soft)',
                        border: '1px solid var(--marsa-border)',
                        color: 'var(--marsa-mood-accent, var(--marsa-accent))',
                      }}
                    >
                      <Sunrise className="w-6 h-6" strokeWidth={1.6} />
                    </div>

                    <h2 className="text-xl sm:text-2xl font-bold" style={{ color: 'var(--marsa-ink)' }}>
                      كبسولة البداية
                    </h2>

                    {prefs.whyIStarted && (
                      <div
                        className="max-w-lg mx-auto rounded-2xl px-5 py-4"
                        style={{
                          backgroundColor: 'var(--marsa-surface-soft)',
                          border: '1px solid var(--marsa-border)',
                        }}
                      >
                        <span className="block text-[11px] mb-1.5" style={{ color: 'var(--marsa-ink-muted)' }}>
                          ليه بدأت؟
                        </span>
                        <MarsaPoeticText className="text-lg sm:text-xl">
                          <span style={{ color: 'var(--marsa-ink)' }}>
                            {prefs.whyIStarted}
                          </span>
                        </MarsaPoeticText>
                      </div>
                    )}

                    <p
                      className="text-sm max-w-md mx-auto leading-relaxed"
                      style={{ color: 'var(--marsa-ink-secondary)' }}
                    >
                      عندك{' '}
                      <span className="font-semibold tabular-nums">
                        {sealedLettersCount}
                      </span>{' '}
                      {sealedLettersCount === 1
                        ? 'جواب مختوم من يوم حلو'
                        : 'جوابات مختومة من أيام حلوة'}{' '}
                      (بتتفتح بالكامل في الدفعة ٣).
                    </p>
                  </section>

                  {/* Live Adventure & Hope ticket suggestion */}
                  {adventureSuggestion && (
                    <div className="space-y-2.5">
                      <p className="text-xs font-medium px-1" style={{ color: 'var(--marsa-ink-muted)' }}>
                        ترشيح دافي يرجّعلك نفس المغامرة:
                      </p>
                      <CinemaTicketCard
                        item={adventureSuggestion}
                        soundEnabled={prefs.soundEnabled}
                        onStartRest={handleOpenTicketRest}
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Door 4: Just Unplug -> Full Vault View (Batch 2) */}
              {activeDoor === 'just_unplug' && (
                <VaultView
                  items={vaultItems}
                  soundEnabled={prefs.soundEnabled}
                  onStartTicketRest={handleOpenTicketRest}
                  onOpenFreeRest={handleOpenFreeRest}
                  onLoadDemo={handleResetDemo}
                  initialDuelOpen={openDuelOnVault}
                  onInitialDuelConsumed={() => setOpenDuelOnVault(false)}
                />
              )}

              {/* Quick Quiet Strip to Shift Mood */}
              <nav
                aria-label="التبديل بين الأبواب"
                className="flex items-center justify-center gap-2 flex-wrap pt-2"
              >
                {MARSA_DOORS.filter((d) => d.id !== activeDoor).map((door) => (
                  <button
                    key={door.id}
                    type="button"
                    onClick={() => handleSelectDoor(door.id)}
                    className="min-h-10 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs cursor-pointer transition-colors"
                    style={{
                      backgroundColor: 'var(--marsa-surface)',
                      border: '1px solid var(--marsa-border)',
                      color: 'var(--marsa-ink-muted)',
                    }}
                  >
                    <span>{door.roomTitle}</span>
                  </button>
                ))}
              </nav>
            </div>
          )}
        </div>
      </div>

      {/* One Sec Pause Overlay */}
      <OneSecPauseOverlay
        open={pauseOpen}
        onClose={() => setPauseOpen(false)}
        onChooseVault={() => {
          setPauseOpen(false);
          setOpenDuelOnVault(false);
          handleSelectDoor('just_unplug');
        }}
        onChooseDuel={() => {
          setPauseOpen(false);
          setOpenDuelOnVault(true);
          handleSelectDoor('just_unplug');
        }}
      />

      {/* Rest License Overlay (Horizon Timer + Completion Choices) */}
      <RestLicenseOverlay
        open={restOpen}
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

      {/* Return Bridge Overlay (Backdrop-Blur Focus Fog) */}
      <ReturnBridgeOverlay
        open={returnOpen}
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
    </div>
  );
}
