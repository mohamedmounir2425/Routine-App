import { useState, useCallback, useEffect, useRef } from 'react';
import { RotateCcw } from 'lucide-react';
import { triggerHaptic } from '../../../utils/haptics';
import { advanceRippleBead } from '../marsaModel';

const CYCLE_SIZE = 33;
const RING_RADIUS = 72;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

interface RippleWave {
  id: number;
}

/**
 * السبحة المائية (Ripple Beads)
 * Single calm tactile circle. No nervous numeric counter.
 * Each tap radiates a soft outward light ripple and gradually warms/brightens
 * the orb + outer glow ring across 33 gentle taps.
 */
export function RippleBeads() {
  const [count, setCount] = useState(0);
  const [justCompleted, setJustCompleted] = useState(false);
  const [ripples, setRipples] = useState<RippleWave[]>([]);
  const nextRippleId = useRef(1);
  const cleanupTimers = useRef<number[]>([]);

  useEffect(() => {
    const timers = cleanupTimers.current;
    return () => {
      for (const timer of timers) {
        window.clearTimeout(timer);
      }
    };
  }, []);

  const ratio = Math.min(1, count / CYCLE_SIZE);
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - ratio);

  const spawnRipple = useCallback(() => {
    const id = nextRippleId.current++;
    setRipples((prev) => [...prev.slice(-4), { id }]);
    const timer = window.setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 1450);
    cleanupTimers.current.push(timer);
  }, []);

  const handleTap = useCallback(() => {
    const step = advanceRippleBead(count, CYCLE_SIZE);
    setCount(step.count);
    setJustCompleted(step.completedCycle);
    spawnRipple();

    if (step.completedCycle) {
      triggerHaptic([18, 80, 26]);
    } else {
      triggerHaptic(10);
    }
  }, [count, spawnRipple]);

  const handleReset = useCallback(() => {
    setCount(0);
    setJustCompleted(false);
    triggerHaptic(12);
  }, []);

  // Soft progressive luminance without any harsh jump
  const innerGlowOpacity = 0.16 + ratio * 0.62;
  const ringOpacity = 0.25 + ratio * 0.72;
  const auraBlurPx = 14 + ratio * 28;
  const auraSpreadOpacity = 0.08 + ratio * 0.34;

  const statusText = justCompleted
    ? 'اكتملت اللفة بهدوء… خد نَفَس عميق'
    : count === 0
      ? 'اضغط بهدوء مع كل ذِكر'
      : 'خلّي إيقاعك بطيء وناعم';

  return (
    <div className="flex flex-col items-center gap-5 py-2 select-none">
      <div className="relative flex items-center justify-center w-48 h-48 sm:w-52 sm:h-52">
        {/* Progressive soft outer aura */}
        <div
          aria-hidden="true"
          className="absolute inset-4 rounded-full pointer-events-none transition-all duration-700 ease-out"
          style={{
            background:
              'radial-gradient(circle, var(--marsa-orb-core) 0%, transparent 72%)',
            filter: `blur(${auraBlurPx}px)`,
            opacity: auraSpreadOpacity,
          }}
        />

        {/* Expanding water-light ripple waves */}
        {ripples.map((wave) => (
          <span
            key={wave.id}
            aria-hidden="true"
            className="marsa-ripple-ring absolute w-32 h-32 rounded-full pointer-events-none border"
            style={{
              borderColor: 'var(--marsa-orb-ring)',
              boxShadow: '0 0 24px var(--marsa-orb-core)',
            }}
          />
        ))}

        {/* Lightweight SVG circular progress halo (no numeric readout) */}
        <svg
          viewBox="0 0 168 168"
          aria-hidden="true"
          className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
        >
          <circle
            cx="84"
            cy="84"
            r={RING_RADIUS}
            fill="none"
            strokeWidth="2"
            style={{ stroke: 'var(--marsa-border)' }}
          />
          <circle
            cx="84"
            cy="84"
            r={RING_RADIUS}
            fill="none"
            strokeWidth={justCompleted ? '3.2' : '2.6'}
            strokeLinecap="round"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={strokeDashoffset}
            className="transition-[stroke-dashoffset,opacity,stroke-width] duration-700 ease-out"
            style={{
              stroke: justCompleted
                ? 'var(--marsa-orb-core)'
                : 'var(--marsa-orb-ring)',
              opacity: ringOpacity,
            }}
          />
        </svg>

        {/* Single calm tactile orb */}
        <button
          type="button"
          onClick={handleTap}
          aria-label="السبحة المائية — اضغط بهدوء مع كل تسبيحة"
          className="relative z-10 w-32 h-32 sm:w-36 sm:h-36 rounded-full cursor-pointer transition-transform duration-300 active:scale-[0.94] focus:outline-none focus-visible:ring-2"
          style={{
            background: `radial-gradient(circle at 38% 34%, var(--marsa-orb-core) 0%, var(--marsa-surface-elevated) 78%)`,
            border: '1px solid var(--marsa-border-strong)',
            boxShadow: `0 0 ${16 + Math.round(ratio * 34)}px var(--marsa-orb-core), inset 0 1px 18px rgba(255, 255, 255, ${(0.08 + innerGlowOpacity * 0.2).toFixed(2)})`,
          }}
        >
          <span
            aria-hidden="true"
            className="block w-full h-full rounded-full transition-opacity duration-700 ease-out"
            style={{
              background:
                'radial-gradient(circle, var(--marsa-orb-core) 0%, transparent 66%)',
              opacity: innerGlowOpacity,
            }}
          />
        </button>
      </div>

      {/* Gentle whisper caption + quiet restart */}
      <div className="flex flex-col items-center gap-2.5 text-center">
        <p
          role="status"
          aria-live="polite"
          className="text-sm font-medium transition-opacity duration-500"
          style={{
            color: justCompleted
              ? 'var(--marsa-ink)'
              : 'var(--marsa-ink-muted)',
          }}
        >
          {statusText}
        </p>

        {count > 0 && (
          <button
            type="button"
            onClick={handleReset}
            className="min-h-10 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium cursor-pointer transition-colors"
            style={{
              color: 'var(--marsa-ink-muted)',
              backgroundColor: 'var(--marsa-surface-soft)',
              border: '1px solid var(--marsa-border)',
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{justCompleted ? 'لفة جديدة هادية' : 'من الأول بهدوء'}</span>
          </button>
        )}
      </div>
    </div>
  );
}
