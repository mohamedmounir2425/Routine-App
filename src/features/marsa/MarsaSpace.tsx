import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { liveQuery } from 'dexie';
import {
  Anchor,
  ArrowRight,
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
import { toast } from 'sonner';
import { db } from '../../db/database';
import { getLocalDateString } from '../../utils/dateUtils';
import { Popover } from 'antd';
import {
  MARSA_DOORS,
  createEmptyMarsaPreferences,
  getMarsaAtmosphereMood,
  type MarsaDoorConfig,
  type MarsaGoodDayLetter,
  type MarsaMood,
  type MarsaPreferences,
  type MarsaVaultItem,
} from './marsaModel';
import {
  clearAllMarsaData,
  ensureMarsaInitialized,
  seedMarsaDemoData,
} from './marsaDemoData';
import { updateMarsaPreferences } from './marsaRepository';
import { MarsaAtmosphere } from './components/MarsaAtmosphere';
import { TranquilityCard } from './components/TranquilityCard';
import { OneSecPauseOverlay } from './components/OneSecPauseOverlay';
import { MarsaPoeticText } from './components/MarsaPoeticText';

export interface MarsaSpaceProps {
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
}

function DoorIcon({ iconKey }: { iconKey: MarsaDoorConfig['iconKey'] }) {
  switch (iconKey) {
    case 'waves':
      return <Waves className="w-5 h-5" strokeWidth={1.6} />;
    case 'compass':
      return <Compass className="w-5 h-5" strokeWidth={1.6} />;
    case 'sunrise':
      return <Sunrise className="w-5 h-5" strokeWidth={1.6} />;
    case 'film':
      return <Film className="w-5 h-5" strokeWidth={1.6} />;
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
  const [activeDoor, setActiveDoor] = useState<MarsaMood | null>(null);
  const [pauseOpen, setPauseOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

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
      const [p, v, l] = await Promise.all([
        db.marsaPreferences.get('default'),
        db.marsaVaultItems.toArray(),
        db.marsaGoodDayLetters.toArray(),
      ]);
      return { p, v, l };
    }).subscribe({
      next: ({ p, v, l }) => {
        if (p) setPrefs(p);
        setVaultItems(v);
        setLetters(l);
      },
      error: (err) => console.error('Marsa liveQuery error:', err),
    });
    return () => sub.unsubscribe();
  }, []);

  const atmosphereMood = getMarsaAtmosphereMood(activeDoor);

  const sealedLettersCount = useMemo(
    () => letters.filter((l) => l.isSealed).length,
    [letters]
  );
  const readyVaultCount = useMemo(
    () => vaultItems.filter((i) => i.status === 'ready').length,
    [vaultItems]
  );
  const inboxVaultCount = useMemo(
    () => vaultItems.filter((i) => i.status === 'inbox').length,
    [vaultItems]
  );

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
        {/* Quiet Header */}
        <header className="flex items-center justify-between gap-2 mb-8 sm:mb-12">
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

        {/* Main Content */}
        {!ready ? (
          <div
            role="status"
            className="py-20 text-center text-sm"
            style={{ color: 'var(--marsa-ink-muted)' }}
          >
            لحظة هدوء…
          </div>
        ) : activeDoor === null ? (
          /* Entry Portal — 4 Doors (How We Feel inspired) */
          <div className="space-y-8 sm:space-y-10">
            <div className="text-center max-w-lg mx-auto pt-2 sm:pt-6">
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
                مفيش مهام هنا. اختار الباب الأقرب ليك دلوقتي.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
              {MARSA_DOORS.map((door) => (
                <button
                  key={door.id}
                  type="button"
                  onClick={() => handleSelectDoor(door.id)}
                  className="group min-h-[112px] sm:min-h-[132px] w-full rounded-[26px] p-5 sm:p-6 text-start flex flex-col justify-between gap-4 cursor-pointer transition-all duration-300 active:scale-[0.985] focus:outline-none focus-visible:ring-2"
                  style={{
                    backgroundColor: 'var(--marsa-surface)',
                    border: '1px solid var(--marsa-border)',
                    backdropFilter: 'blur(14px)',
                  }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className="w-11 h-11 rounded-2xl flex items-center justify-center transition-transform duration-300 group-hover:scale-105"
                      style={{
                        backgroundColor: 'var(--marsa-surface-soft)',
                        border: '1px solid var(--marsa-border)',
                        color: 'var(--marsa-ink)',
                      }}
                    >
                      <DoorIcon iconKey={door.iconKey} />
                    </span>

                    <span
                      className="text-[11px] font-medium px-2.5 py-1 rounded-full"
                      style={{
                        backgroundColor: 'var(--marsa-surface-soft)',
                        color: 'var(--marsa-ink-muted)',
                      }}
                    >
                      {door.roomTitle}
                    </span>
                  </div>

                  <div>
                    <div
                      className="text-base sm:text-lg font-bold leading-snug"
                      style={{ color: 'var(--marsa-ink)' }}
                    >
                      {door.label}
                    </div>
                    <div
                      className="text-xs mt-1 leading-relaxed"
                      style={{ color: 'var(--marsa-ink-muted)' }}
                    >
                      {door.hint}
                    </div>
                  </div>
                </button>
              ))}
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
                <div className="text-end">
                  <div
                    className="text-xs font-medium"
                    style={{ color: 'var(--marsa-ink-muted)' }}
                  >
                    {activeDoorConfig.label}
                  </div>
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
                  backgroundColor: 'var(--marsa-surface)',
                  border: '1px solid var(--marsa-border)',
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

                <h2
                  className="text-xl sm:text-2xl font-bold"
                  style={{ color: 'var(--marsa-ink)' }}
                >
                  مرآة الإثبات
                </h2>
                <p
                  className="text-sm max-w-md mx-auto leading-relaxed"
                  style={{ color: 'var(--marsa-ink-secondary)' }}
                >
                  بتهدّي صوت المقارنة وبتفكّرك باللي قطعته فعلاً — بهدوء ومن غير أرقام تضايقك.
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

            {/* Door 3: Lost Spark -> Start Capsule Placeholder (Batches 2 & 3) */}
            {activeDoor === 'lost_spark' && (
              <section
                className="rounded-[28px] p-7 sm:p-10 text-center space-y-5"
                style={{
                  backgroundColor: 'var(--marsa-surface)',
                  border: '1px solid var(--marsa-border)',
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

                <h2
                  className="text-xl sm:text-2xl font-bold"
                  style={{ color: 'var(--marsa-ink)' }}
                >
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
                    <span
                      className="block text-[11px] mb-1.5"
                      style={{ color: 'var(--marsa-ink-muted)' }}
                    >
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
                  هتتفتح هنا قريب مع خزنة الأمل.
                </p>

                <span
                  className="inline-flex items-center rounded-full px-3.5 py-1.5 text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--marsa-surface-soft)',
                    border: '1px solid var(--marsa-border)',
                    color: 'var(--marsa-ink-muted)',
                  }}
                >
                  تتربط بالخطط والجوابات والخزنة في الدفعتين ٢ و٣
                </span>
              </section>
            )}

            {/* Door 4: Just Unplug -> Vault Placeholder (Batch 2) */}
            {activeDoor === 'just_unplug' && (
              <section
                className="rounded-[28px] p-7 sm:p-10 text-center space-y-4"
                style={{
                  backgroundColor: 'var(--marsa-surface)',
                  border: '1px solid var(--marsa-border)',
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
                  <Film className="w-6 h-6" strokeWidth={1.6} />
                </div>

                <h2
                  className="text-xl sm:text-2xl font-bold"
                  style={{ color: 'var(--marsa-ink)' }}
                >
                  خزنة الفصلان
                </h2>
                <p
                  className="text-sm max-w-md mx-auto leading-relaxed"
                  style={{ color: 'var(--marsa-ink-secondary)' }}
                >
                  جاهز فيها دلوقتي{' '}
                  <span className="font-semibold tabular-nums">
                    {readyVaultCount}
                  </span>{' '}
                  اختيار للسهرة، و{' '}
                  <span className="font-semibold tabular-nums">
                    {inboxVaultCount}
                  </span>{' '}
                  في صندوق «سمعت عنه».
                </p>

                <span
                  className="inline-flex items-center rounded-full px-3.5 py-1.5 text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--marsa-surface-soft)',
                    border: '1px solid var(--marsa-border)',
                    color: 'var(--marsa-ink-muted)',
                  }}
                >
                  تتفعل بالكامل في الدفعة ٢
                </span>
              </section>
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

      {/* One Sec Pause Overlay */}
      <OneSecPauseOverlay
        open={pauseOpen}
        onClose={() => setPauseOpen(false)}
        onChooseVault={() => {
          setPauseOpen(false);
          handleSelectDoor('just_unplug');
        }}
      />
    </div>
  );
}
