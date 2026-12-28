import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ExternalLink,
  Plus,
  Stamp,
  X,
} from 'lucide-react';
import { triggerHaptic } from '../../../utils/haptics';
import { playMarsaCue } from '../marsaAudio';
import {
  MARSA_MEMORY_STAMP_LABELS,
  MARSA_REST_DURATION_PRESETS,
  computeHorizonState,
  type MarsaMemoryStamp,
  type MarsaRestSession,
  type MarsaVaultItem,
} from '../marsaModel';

const STAMP_KEYS = Object.keys(MARSA_MEMORY_STAMP_LABELS) as MarsaMemoryStamp[];

export interface RestLicenseOverlayProps {
  open: boolean;
  activeSession: MarsaRestSession | null;
  pendingItem: MarsaVaultItem | null;
  linkedItem: MarsaVaultItem | null;
  soundEnabled: boolean;
  onClose: () => void;
  onStartSession: (durationMinutes: number, item?: MarsaVaultItem | null) => Promise<void>;
  onExtendSession: (sessionId: string, extraMinutes: number) => Promise<void>;
  onFinishSession: (sessionId: string) => Promise<void>;
  onStampAndFinish: (
    sessionId: string,
    vaultItemId: string | null | undefined,
    stamp: MarsaMemoryStamp
  ) => Promise<void>;
  onReadyToReturn: (sessionId: string) => Promise<void>;
}

/**
 * «رخصة الراحة» (Rest License + Horizon Timer):
 * - Duration setup OR persistent active session restored across refreshes
 * - Calm SVG sunset arc (no nervous MM:SS countdown)
 * - Completion choices: +15m consciously, stamp memory, or cross Return Bridge
 */
export function RestLicenseOverlay({
  open,
  activeSession,
  pendingItem,
  linkedItem,
  soundEnabled,
  onClose,
  onStartSession,
  onExtendSession,
  onFinishSession,
  onStampAndFinish,
  onReadyToReturn,
}: RestLicenseOverlayProps) {
  const [selectedMinutes, setSelectedMinutes] = useState<number>(30);
  const [customMinutes, setCustomMinutes] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [forcedCompletion, setForcedCompletion] = useState(false);
  const [pickingStamp, setPickingStamp] = useState(false);
  const playedEndRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open || !activeSession) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, [open, activeSession]);

  useEffect(() => {
    if (!open) {
      setForcedCompletion(false);
      setPickingStamp(false);
    }
  }, [open]);

  const horizon = useMemo(() => {
    if (!activeSession) return null;
    return computeHorizonState(
      activeSession.startedAt,
      activeSession.plannedEndAt,
      nowMs
    );
  }, [activeSession, nowMs]);

  const showCompletion = Boolean(
    activeSession && (forcedCompletion || horizon?.isFinished)
  );

  useEffect(() => {
    if (showCompletion && activeSession && playedEndRef.current !== activeSession.id) {
      playedEndRef.current = activeSession.id;
      playMarsaCue('restEnd', soundEnabled);
    }
  }, [showCompletion, activeSession, soundEnabled]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  // Horizon arc geometry: semicircle from (28, 128) to (252, 128) centered at (140, 128), r=112
  const cx = 140;
  const cy = 128;
  const r = 112;
  const progress = horizon?.progress ?? 0;
  const angle = Math.PI * (1 - progress); // PI (start/left) -> 0 (sunset/right)
  const sunX = cx + r * Math.cos(angle);
  const sunY = cy - r * Math.sin(angle);

  const handleStart = async () => {
    const parsedCustom = Number(customMinutes);
    const duration =
      customMinutes.trim() && Number.isFinite(parsedCustom) && parsedCustom >= 1
        ? Math.min(360, Math.round(parsedCustom))
        : selectedMinutes;
    setForcedCompletion(false);
    setPickingStamp(false);
    triggerHaptic(12);
    await onStartSession(duration, pendingItem);
  };

  const handleExtend = async () => {
    if (!activeSession) return;
    setForcedCompletion(false);
    setPickingStamp(false);
    playedEndRef.current = null;
    triggerHaptic(10);
    await onExtendSession(activeSession.id, 15);
  };

  const displayItem = activeSession ? linkedItem : pendingItem;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="رخصة الراحة"
      className="fixed inset-0 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
      style={{
        zIndex: 'var(--z-modal)',
        backgroundColor: 'rgba(11, 15, 24, 0.72)',
        backdropFilter: 'blur(20px)',
      }}
    >
      <div
        className="relative w-full max-w-lg rounded-[32px] p-6 sm:p-8 shadow-2xl my-auto"
        style={{
          backgroundColor: 'var(--marsa-surface-elevated)',
          border: '1px solid var(--marsa-border-strong)',
          color: 'var(--marsa-ink)',
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="تصغير رخصة الراحة بهدوء"
          className="absolute top-4 end-4 min-w-10 min-h-10 rounded-full flex items-center justify-center cursor-pointer"
          style={{
            backgroundColor: 'var(--marsa-surface-soft)',
            color: 'var(--marsa-ink-secondary)',
          }}
        >
          <X className="w-4 h-4" />
        </button>

        {/* MODE 1: Setup Duration */}
        {!activeSession && (
          <div className="space-y-6 text-center">
            <div className="space-y-2 pt-1">
              <span
                className="inline-flex items-center rounded-full px-3 py-1 text-[11px] font-medium"
                style={{
                  backgroundColor: 'var(--marsa-accent-soft)',
                  color: 'var(--marsa-ink)',
                }}
              >
                رخصة راحة بوعي
              </span>
              <h2 className="text-2xl font-bold">هتفصل قد إيه؟</h2>
              <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--marsa-ink-muted)' }}>
                {displayItem
                  ? `مع «${displayItem.title}» — راحة حلال من غير ذنب ولا مراقبة للوقت.`
                  : 'خد وقتك كامل بهدوء؛ لما يخلص هنناديلك بلطف.'}
              </p>
            </div>

            <div className="flex items-center justify-center gap-2 flex-wrap">
              {MARSA_REST_DURATION_PRESETS.map((preset) => {
                const active = !customMinutes.trim() && selectedMinutes === preset.minutes;
                return (
                  <button
                    key={preset.minutes}
                    type="button"
                    onClick={() => {
                      setCustomMinutes('');
                      setSelectedMinutes(preset.minutes);
                    }}
                    className="min-h-11 rounded-2xl px-4 text-sm font-semibold cursor-pointer transition-all"
                    style={{
                      backgroundColor: active ? 'var(--marsa-accent)' : 'var(--marsa-surface-soft)',
                      color: active ? '#fffdf9' : 'var(--marsa-ink)',
                      border: '1px solid var(--marsa-border-strong)',
                    }}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="max-w-[200px] mx-auto">
              <label className="block text-[11px] mb-1.5" style={{ color: 'var(--marsa-ink-muted)' }}>
                أو مدة مخصصة (بالدقايق)
              </label>
              <input
                type="number"
                min={1}
                max={360}
                value={customMinutes}
                onChange={(e) => setCustomMinutes(e.target.value)}
                placeholder="مثلاً 45"
                className="w-full min-h-11 rounded-2xl px-4 text-center text-base sm:text-sm focus:outline-none tabular-nums"
                style={{
                  backgroundColor: 'var(--marsa-surface-soft)',
                  border: '1px solid var(--marsa-border)',
                  color: 'var(--marsa-ink)',
                }}
              />
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => void handleStart()}
                className="min-h-12 w-full rounded-2xl text-sm font-semibold cursor-pointer transition-all active:scale-[0.98]"
                style={{
                  backgroundColor: 'var(--marsa-accent)',
                  color: '#fffdf9',
                }}
              >
                ابدأ رخصة الراحة
              </button>

              {displayItem?.link && (
                <a
                  href={displayItem.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-11 w-full inline-flex items-center justify-center gap-1.5 rounded-2xl text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--marsa-surface-soft)',
                    border: '1px solid var(--marsa-border)',
                    color: 'var(--marsa-ink)',
                  }}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>افتح الرابط</span>
                </a>
              )}
            </div>
          </div>
        )}

        {/* MODE 2: Active Horizon Timer */}
        {activeSession && !showCompletion && horizon && (
          <div className="space-y-6 text-center">
            <div className="space-y-1 pt-1">
              <p className="text-xs font-medium" style={{ color: 'var(--marsa-ink-muted)' }}>
                رخصة راحة شغالة
              </p>
              {activeSession.vaultItemTitle && (
                <h2 className="text-lg font-bold leading-snug">
                  {activeSession.vaultItemTitle}
                </h2>
              )}
            </div>

            {/* Horizon SVG Arc (Golden-Hour Sunset) */}
            <div className="mx-auto max-w-[300px]">
              <svg viewBox="0 0 280 156" className="w-full h-auto" aria-hidden="true">
                <defs>
                  <radialGradient id="marsa-sun-glow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="var(--marsa-orb-core)" stopOpacity="0.95" />
                    <stop offset="100%" stopColor="var(--marsa-orb-core)" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Horizon base line */}
                <line
                  x1="18"
                  y1={cy}
                  x2="262"
                  y2={cy}
                  stroke="var(--marsa-border-strong)"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />

                {/* Track arc */}
                <path
                  d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
                  fill="none"
                  stroke="var(--marsa-border)"
                  strokeWidth="2.5"
                  strokeDasharray="4 6"
                />

                {/* Elapsed arc */}
                <path
                  d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${sunX.toFixed(1)} ${sunY.toFixed(1)}`}
                  fill="none"
                  stroke="var(--marsa-orb-ring)"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  className="transition-all duration-1000 ease-out"
                />

                {/* Soft glowing sun orb */}
                <circle
                  cx={sunX}
                  cy={sunY}
                  r="26"
                  fill="url(#marsa-sun-glow)"
                  className="transition-all duration-1000 ease-out"
                />
                <circle
                  cx={sunX}
                  cy={sunY}
                  r="8"
                  fill="var(--marsa-orb-core)"
                  stroke="var(--marsa-ink)"
                  strokeOpacity="0.25"
                  strokeWidth="1"
                  className="transition-all duration-1000 ease-out"
                />
              </svg>

              <p
                role="status"
                aria-live="polite"
                className="text-base font-semibold mt-1"
                style={{ color: 'var(--marsa-ink)' }}
              >
                {horizon.calmLabel}
              </p>
              <p className="text-xs mt-1.5" style={{ color: 'var(--marsa-ink-muted)' }}>
                سيب الموبايل وافصل براحتك — جلستك محفوظة لو قفلت الصفحة.
              </p>
            </div>

            <div className="flex flex-col gap-2.5 max-w-sm mx-auto">
              {displayItem?.link && (
                <a
                  href={displayItem.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-11 w-full inline-flex items-center justify-center gap-1.5 rounded-2xl text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--marsa-accent)',
                    color: '#fffdf9',
                  }}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>افتح الرابط</span>
                </a>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setForcedCompletion(true)}
                  className="min-h-11 inline-flex items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--marsa-accent-soft)',
                    border: '1px solid var(--marsa-border-strong)',
                    color: 'var(--marsa-ink)',
                  }}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>خلصت</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-11 inline-flex items-center justify-center rounded-2xl px-3 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--marsa-surface-soft)',
                    border: '1px solid var(--marsa-border)',
                    color: 'var(--marsa-ink-secondary)',
                  }}
                >
                  تصغير بهدوء
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODE 3: Completion View («ارتحت شوية؟») */}
        {activeSession && showCompletion && (
          <div className="space-y-6 text-center">
            <div className="space-y-2 pt-2">
              <span
                className="inline-flex items-center rounded-full px-3 py-1 text-[11px] font-medium"
                style={{
                  backgroundColor: 'var(--marsa-accent-soft)',
                  color: 'var(--marsa-ink)',
                }}
              >
                انتهت رخصة الراحة
              </span>
              <h2 className="text-2xl font-bold">ارتحت شوية؟</h2>
              <p className="text-xs sm:text-sm" style={{ color: 'var(--marsa-ink-muted)' }}>
                {activeSession.vaultItemTitle
                  ? `كان وقتك مع «${activeSession.vaultItemTitle}». اختار خطوتك الجاية بهدوء.`
                  : 'اختار تحب تعمل إيه دلوقتي.'}
              </p>
            </div>

            {!pickingStamp ? (
              <div className="flex flex-col gap-2.5 max-w-sm mx-auto">
                <button
                  type="button"
                  onClick={() => void handleExtend()}
                  className="min-h-12 w-full inline-flex items-center justify-center gap-2 rounded-2xl px-4 text-sm font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--marsa-surface-soft)',
                    border: '1px solid var(--marsa-border-strong)',
                    color: 'var(--marsa-ink)',
                  }}
                >
                  <Plus className="w-4 h-4" />
                  <span>زود ١٥ د بوعي</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (activeSession.vaultItemId) {
                      setPickingStamp(true);
                    } else {
                      void onFinishSession(activeSession.id);
                    }
                  }}
                  className="min-h-12 w-full inline-flex items-center justify-center gap-2 rounded-2xl px-4 text-sm font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--marsa-accent-soft)',
                    border: '1px solid var(--marsa-border-strong)',
                    color: 'var(--marsa-ink)',
                  }}
                >
                  <Stamp className="w-4 h-4" />
                  <span>{activeSession.vaultItemId ? 'ختم الذاكرة' : 'اقفل الاستراحة بهدوء'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void onReadyToReturn(activeSession.id)}
                  className="min-h-12 w-full inline-flex items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--marsa-accent)',
                    color: '#fffdf9',
                  }}
                >
                  <span>جاهز أرجع</span>
                  <ArrowLeft className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="space-y-4 max-w-sm mx-auto">
                <p className="text-xs font-medium" style={{ color: 'var(--marsa-ink-secondary)' }}>
                  اختار الختم اللي يصف إحساسك بالتذكرة دي:
                </p>
                <div className="flex flex-col gap-2">
                  {STAMP_KEYS.map((stamp) => (
                    <button
                      key={stamp}
                      type="button"
                      onClick={() => {
                        playMarsaCue('stampPress', soundEnabled);
                        triggerHaptic([12, 40, 18]);
                        void onStampAndFinish(
                          activeSession.id,
                          activeSession.vaultItemId,
                          stamp
                        );
                      }}
                      className="min-h-12 w-full rounded-2xl px-4 text-sm font-bold cursor-pointer transition-all active:scale-[0.98]"
                      style={{
                        backgroundColor: 'var(--marsa-ticket-surface)',
                        border: '1.5px solid var(--marsa-stamp-ink)',
                        color: 'var(--marsa-stamp-ink)',
                      }}
                    >
                      {MARSA_MEMORY_STAMP_LABELS[stamp]}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setPickingStamp(false)}
                  className="text-xs cursor-pointer"
                  style={{ color: 'var(--marsa-ink-muted)' }}
                >
                  رجوع
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
