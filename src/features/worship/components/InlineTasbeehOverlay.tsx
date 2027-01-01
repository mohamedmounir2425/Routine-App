import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Hand, Hash, Minus, Moon, RotateCcw, X } from 'lucide-react';
import type { Options as ConfettiOptions } from 'canvas-confetti';
const fireConfetti = (opts?: ConfettiOptions) => { void import('canvas-confetti').then((m) => m.default(opts)).catch(() => {}); };
import { tasbeehAudio } from '../tasbeeh/tasbeehAudio';
import { IslamicPatternBg, TasbeehIcon } from './WorshipIcons';
import { OledBatterySaverOverlay } from './OledBatterySaverOverlay';
import { triggerHaptic } from '../../../utils/haptics';

interface InlineTasbeehOverlayProps {
  open: boolean;
  dhikrText: string;
  initialCount: number;
  targetCount: number;
  soundEnabled: boolean;
  onSyncCount: (nextCount: number) => void;
  onComplete: () => void;
  onClose: () => void;
}

const P0 = { x: -16, y: 268 };
const P1 = { x: 155, y: 112 };
const P2 = { x: 396, y: 54 };

function bezierPoint(t: number): { x: number; y: number } {
  const u = 1 - t;
  return {
    x: u * u * P0.x + 2 * u * t * P1.x + t * t * P2.x,
    y: u * u * P0.y + 2 * u * t * P1.y + t * t * P2.y,
  };
}

const LOWER_STACK_BASE = [-0.07, 0.04, 0.15, 0.26, 0.37, 0.48];
const UPPER_STACK_BASE = [0.73, 0.85, 0.97];
const LOWER_STEP = 0.11;
const UPPER_STEP = 0.12;

export const InlineTasbeehOverlay: React.FC<InlineTasbeehOverlayProps> = ({
  open,
  dhikrText,
  initialCount,
  targetCount,
  soundEnabled,
  onSyncCount,
  onComplete,
  onClose,
}) => {
  const [mode, setMode] = useState<'beads' | 'digital'>('beads');
  const [batterySaver, setBatterySaver] = useState(false);
  const [count, setCount] = useState(initialCount);
  const countRef = useRef(initialCount);
  const [tapPulse, setTapPulse] = useState(false);
  const [animProgress, setAnimProgress] = useState(0);
  const rafRef = useRef<number | null>(null);
  const completeTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (completeTimerRef.current !== null) window.clearTimeout(completeTimerRef.current);
      if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
    };
  }, []);
  const [sparks, setSparks] = useState<
    Array<{ id: number; x: number; y: number; text: string; isMilestone: boolean }>
  >([]);
  const sparkIdRef = useRef(0);
  const advancingRef = useRef(false);

  useEffect(() => {
    if (open) {
      setCount(initialCount);
      countRef.current = initialCount;
      advancingRef.current = false;
    }
  }, [open, initialCount, dhikrText]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const triggerBeadAnimation = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    const start = performance.now();
    const duration = 175;
    const step = (now: number) => {
      const raw = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - raw, 3);
      if (raw < 1) {
        setAnimProgress(eased);
        rafRef.current = requestAnimationFrame(step);
      } else {
        setAnimProgress(0);
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(step);
  }, []);

  const spawnSpark = useCallback(
    (e: React.MouseEvent | undefined, nextVal: number, safeTarget: number) => {
      const x =
        e && e.clientX > 0
          ? e.clientX
          : typeof window !== 'undefined'
            ? window.innerWidth / 2
            : 180;
      const y =
        e && e.clientY > 0
          ? e.clientY
          : typeof window !== 'undefined'
            ? window.innerHeight * 0.56
            : 320;
      const isDoneNow = nextVal >= safeTarget;
      const clean = dhikrText.replace(/[()﴿﴾«»]/g, '').trim();
      const words = clean.split(/\s+/).filter(Boolean);
      const isShort = words.length > 0 && words.length <= 4 && clean.length <= 32;
      const text = isShort
        ? isDoneNow && safeTarget > 1
          ? `${clean} ✦`
          : clean
        : isDoneNow
          ? safeTarget === 1
            ? 'تقبّل الله ✦'
            : `${safeTarget}/${safeTarget} ✦`
          : `${nextVal}/${safeTarget} ✦`;

      const id = ++sparkIdRef.current;
      setSparks((prev) => [...prev.slice(-8), { id, x, y, text, isMilestone: isDoneNow }]);
      window.setTimeout(() => {
        setSparks((prev) => prev.filter((sp) => sp.id !== id));
      }, 880);
    },
    [dhikrText]
  );

  const handleTap = useCallback(
    (e?: React.MouseEvent) => {
      const safeTarget = Math.max(1, targetCount);
      // If dhikr was ALREADY completed when entering inline Tasbeeh, tapping advances to the next dhikr!
      if (countRef.current >= safeTarget) {
        if (!advancingRef.current) {
          advancingRef.current = true;
          onComplete();
        }
        return;
      }

      const next = countRef.current + 1;
      countRef.current = next;
      setCount(next);
      onSyncCount(next);
      if (!batterySaver) {
        spawnSpark(e, next, safeTarget);
      }

      setTapPulse(true);
      if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
      pulseTimerRef.current = window.setTimeout(() => setTapPulse(false), 120);
      if (mode === 'beads' && !batterySaver) triggerBeadAnimation();

      if (next >= safeTarget) triggerHaptic([55, 45, 85]);
      else if (next % 33 === 0) triggerHaptic([24, 30, 24]);
      else triggerHaptic(10);

      if (next >= safeTarget) {
        advancingRef.current = true;
        if (soundEnabled) {
          tasbeehAudio.playCompletionHarmony();
        }
        if (!batterySaver) {
          try {
            fireConfetti({ particleCount: 40, spread: 50, origin: { y: 0.65 } });
          } catch {
            // ignore
          }
        }
        if (completeTimerRef.current !== null) window.clearTimeout(completeTimerRef.current);
        completeTimerRef.current = window.setTimeout(() => {
          completeTimerRef.current = null;
          onComplete();
        }, batterySaver ? 240 : 420);
      } else if (soundEnabled) {
        if (next % 33 === 0) {
          tasbeehAudio.playWitnessMilestone();
        } else {
          tasbeehAudio.playBeadTap();
        }
      }
    },
    [targetCount, onSyncCount, batterySaver, spawnSpark, mode, triggerBeadAnimation, soundEnabled, onComplete]
  );

  if (!open) return null;

  const safeTarget = Math.max(1, targetCount);
  const remaining = Math.max(0, safeTarget - count);

  const overlay = (
    <div
      dir="rtl"
      className="fixed inset-0 z-[2600] worship-zen-fullscreen h-[100dvh] w-screen flex flex-col overflow-hidden select-none pt-[max(12px,env(safe-area-inset-top))] pb-[max(12px,env(safe-area-inset-bottom))]"
      style={{ color: '#f8fafc' }}
    >
      <IslamicPatternBg />

      {/* Clean Harmonious Single-Row Glass Header */}
      <div className="relative z-20 flex items-center justify-between gap-2 px-4 pt-2.5 shrink-0">
        <div
          className="flex items-center p-0.5 rounded-xl"
          style={{
            backgroundColor: 'rgba(0, 0, 0, 0.28)',
            border: '1px solid rgba(255, 255, 255, 0.13)',
          }}
        >
          <button
            type="button"
            onClick={() => setMode('beads')}
            className="h-8 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-all"
            style={
              mode === 'beads'
                ? {
                    backgroundColor: 'rgba(124, 160, 79, 0.32)',
                    border: '1px solid rgba(124, 160, 79, 0.55)',
                    color: '#f8fafc',
                  }
                : {
                    backgroundColor: 'transparent',
                    border: '1px solid transparent',
                    color: 'rgba(248, 250, 252, 0.65)',
                  }
            }
          >
            <TasbeehIcon size={13} />
            <span>خرز</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('digital')}
            className="h-8 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-all"
            style={
              mode === 'digital'
                ? {
                    backgroundColor: 'rgba(124, 160, 79, 0.32)',
                    border: '1px solid rgba(124, 160, 79, 0.55)',
                    color: '#f8fafc',
                  }
                : {
                    backgroundColor: 'transparent',
                    border: '1px solid transparent',
                    color: 'rgba(248, 250, 252, 0.65)',
                  }
            }
          >
            <Hash size={13} />
            <span>رقمية</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setBatterySaver(true)}
            className="h-9 px-2.5 rounded-xl flex items-center gap-1 text-xs font-bold cursor-pointer"
            style={{
              backgroundColor: 'rgba(212, 173, 84, 0.16)',
              border: '1px solid rgba(212, 173, 84, 0.38)',
              color: '#ecd086',
            }}
            title="وضع توفير البطارية"
          >
            <Moon size={14} strokeWidth={1.85} />
          </button>

          <button
            type="button"
            onClick={() => {
              if (countRef.current <= 0) return;
              const next = countRef.current - 1;
              countRef.current = next;
              setCount(next);
              onSyncCount(next);
            }}
            className="w-9 h-9 rounded-xl bg-black/30 hover:bg-black/45 border border-white/12 flex items-center justify-center text-white cursor-pointer"
            aria-label="تراجع -1"
          >
            <Minus size={15} />
          </button>
          <button
            type="button"
            onClick={() => {
              countRef.current = 0;
              setCount(0);
              onSyncCount(0);
            }}
            className="w-9 h-9 rounded-xl bg-black/30 hover:bg-black/45 border border-white/12 flex items-center justify-center text-white cursor-pointer"
            aria-label="إعادة التصفير"
          >
            <RotateCcw size={15} />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3 rounded-xl bg-black/30 hover:bg-black/45 border border-white/15 flex items-center gap-1 text-white/90 text-xs font-bold cursor-pointer"
            aria-label="العودة للأذكار"
          >
            <X size={15} />
            <span>رجوع</span>
          </button>
        </div>
      </div>

      {/* Dhikr Text + Subtle Counter Line */}
      <div className="relative z-20 px-5 pt-3 text-center max-w-xl mx-auto shrink-0 space-y-1.5">
        <p className="dhikr-text text-lg sm:text-2xl font-black text-white leading-relaxed line-clamp-3 m-0">
          {dhikrText}
        </p>
        <div className="text-xs font-bold text-white/70 flex items-center justify-center gap-2.5">
          <span>
            العدد: <strong className="font-mono text-amber-300">{count} / {safeTarget}</strong>
          </span>
          <span className="opacity-30">·</span>
          <span>
            المتبقي: <strong className="font-mono text-white/90">{remaining}</strong>
          </span>
        </div>
      </div>

      {/* Full Lower Tap Zone */}
      {mode === 'beads' ? (
        <div
          onClick={handleTap}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              handleTap();
            }
          }}
          className="relative z-10 flex-1 w-full cursor-pointer overflow-hidden flex flex-col justify-between"
        >
          <div className="px-7 pt-3 flex justify-end pointer-events-none">
            <span
              className={`font-mono text-5xl sm:text-6xl font-black tracking-wider text-white transition-transform duration-100 ${
                tapPulse ? 'scale-110 text-amber-200' : 'scale-100'
              }`}
            >
              {count}
            </span>
          </div>

          <div className="relative flex-1 w-full flex items-center justify-center pointer-events-none">
            <svg viewBox="0 0 380 280" preserveAspectRatio="xMidYMid slice" className="w-full h-full max-w-[460px]">
              <defs>
                <radialGradient id="inlineGoldBead" cx="34%" cy="28%" r="68%">
                  <stop offset="0%" stopColor="#fff7b8" />
                  <stop offset="42%" stopColor="#f7c12c" />
                  <stop offset="82%" stopColor="#c9850c" />
                  <stop offset="100%" stopColor="#8f5804" />
                </radialGradient>
              </defs>
              <path
                d={`M ${P0.x} ${P0.y} Q ${P1.x} ${P1.y} ${P2.x} ${P2.y}`}
                fill="none"
                stroke="rgba(255,255,255,0.52)"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              {LOWER_STACK_BASE.map((baseT, idx) => {
                const isGliding = idx === LOWER_STACK_BASE.length - 1;
                const t = isGliding
                  ? baseT + (UPPER_STACK_BASE[0] - baseT) * animProgress
                  : baseT + LOWER_STEP * animProgress;
                const pt = bezierPoint(t);
                return (
                  <circle
                    key={`l-${idx}`}
                    cx={pt.x}
                    cy={pt.y}
                    r={isGliding && animProgress > 0 ? 22.5 : 21.5}
                    fill="url(#inlineGoldBead)"
                  />
                );
              })}
              {UPPER_STACK_BASE.map((baseT, idx) => {
                // No beads on the right before the first tap; show up to `count` beads
                if (idx >= count) return null;
                const pt = bezierPoint(baseT + UPPER_STEP * animProgress);
                return <circle key={`u-${idx}`} cx={pt.x} cy={pt.y} r={21.5} fill="url(#inlineGoldBead)" />;
              })}
            </svg>
          </div>

          <div className="px-6 pb-4 flex items-center gap-2 text-xs text-white/80 font-bold pointer-events-none">
            <Hand size={18} />
            <span>{remaining === 0 ? 'اكتمل الذكر — اضغط للانتقال للتالي' : 'اضغط في أي مكان للعدّ'}</span>
          </div>
        </div>
      ) : (
        <div
          onClick={(e) => handleTap(e)}
          className="relative z-10 flex-1 w-full flex items-end justify-center pb-6 cursor-pointer"
        >
          <div className="relative w-[258px] h-[328px] flex items-center justify-center">
            <svg viewBox="0 0 280 350" className="absolute inset-0 w-full h-full drop-shadow-2xl pointer-events-none">
              <path
                d="M140 8 C218 8 268 42 268 112 C268 158 242 182 238 228 C234 295 202 342 140 342 C78 342 46 295 42 228 C38 182 12 158 12 112 C12 42 62 8 140 8 Z"
                fill="#052A2C"
                stroke="#F5B727"
                strokeWidth="3.5"
              />
            </svg>
            <div className="relative z-10 w-full h-full flex flex-col items-center justify-between pt-10 pb-8 px-6">
              <div className="w-[202px] rounded-[20px] bg-[#041415] p-2.5 shadow-inner pointer-events-none">
                <div
                  className="rounded-[12px] px-3 py-2"
                  style={{ background: 'var(--w-lcd-bg)', color: 'var(--w-lcd-ink)' }}
                >
                  <div className="text-left font-mono text-5xl font-black tracking-widest leading-none">
                    {count}
                  </div>
                  <div className="mt-1.5 pt-1 border-t border-dashed border-black/35 flex items-center justify-between text-xs font-mono font-bold">
                    <span>{count}/{safeTarget}</span>
                    <span>متبقي: {remaining}</span>
                  </div>
                </div>
              </div>

              <div
                className={`w-[104px] h-[104px] rounded-full border-[3px] border-[#041415] shadow-xl transition-transform duration-100 ${
                  tapPulse ? 'scale-95' : 'scale-100'
                }`}
                style={{
                  background: 'radial-gradient(circle at 38% 30%, #fef08a 0%, #f5c342 46%, #b88214 100%)',
                }}
              />
            </div>
          </div>
        </div>
      )}
      {/* Floating Dhikr Sparks inside Inline Tasbeeh */}
      {sparks.length > 0 && (
        <div className="fixed inset-0 z-[2700] pointer-events-none overflow-hidden" dir="rtl">
          {sparks.map((sp) => (
            <span
              key={sp.id}
              className="worship-dhikr-spark fixed font-tajawal font-black whitespace-nowrap select-none"
              style={{
                left: `${sp.x}px`,
                top: `${sp.y - 16}px`,
                fontSize: sp.isMilestone ? '1.2rem' : '0.98rem',
                color: sp.isMilestone ? '#fde68a' : '#ecd086',
              }}
            >
              {sp.text}
            </span>
          ))}
        </div>
      )}
      <OledBatterySaverOverlay
        open={batterySaver}
        dhikrText={dhikrText}
        subtitleLabel="سبحة الأذكار · وضع توفير البطارية"
        currentCount={count}
        targetCount={safeTarget}
        onTap={(e) => handleTap(e)}
        onExit={() => setBatterySaver(false)}
      />
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(overlay, document.body) : overlay;
};
