import { useEffect, useState } from 'react';
import { Film, RotateCcw, Shuffle, X } from 'lucide-react';
import { triggerHaptic } from '../../../utils/haptics';
import type { MarsaMood } from '../marsaModel';
import { MarsaModalPortal } from './MarsaModalPortal';

const PAUSE_SECONDS = 5;
const RING_RADIUS = 64;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export interface OneSecPauseOverlayProps {
  open: boolean;
  mood?: MarsaMood;
  onClose: () => void;
  onChooseVault: () => void;
  onChooseDuel?: () => void;
}

/**
 * «هسرح في الريلز» — One Sec Pause overlay.
 * A gentle 5-second breathing interruption before offering real rest instead of scrolling.
 */
export function OneSecPauseOverlay({
  open,
  mood,
  onClose,
  onChooseVault,
  onChooseDuel,
}: OneSecPauseOverlayProps) {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!open) {
      setElapsedMs(0);
      return;
    }

    const totalMs = PAUSE_SECONDS * 1000;
    const start = Date.now();
    setElapsedMs(0);

    const interval = window.setInterval(() => {
      const next = Math.min(totalMs, Date.now() - start);
      setElapsedMs(next);
      if (next >= totalMs) {
        window.clearInterval(interval);
        triggerHaptic(14);
      }
    }, 60);

    return () => window.clearInterval(interval);
  }, [open, round]);

  if (!open) return null;

  const totalMs = PAUSE_SECONDS * 1000;
  const progress = Math.min(1, elapsedMs / totalMs);
  const done = elapsedMs >= totalMs;
  const secondsLeft = Math.max(0, Math.ceil((totalMs - elapsedMs) / 1000));
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - progress);
  const phaseLabel = done
    ? 'تمام… اختار اللي يريحك فعلاً'
    : progress < 0.5
      ? 'خد نَفَس هادي لجوه…'
      : 'وسيبه يخرج براحته…';

  return (
    <MarsaModalPortal
      open={open}
      mood={mood}
      ariaLabel="وقفة تنفس قبل السرحان"
      onClose={onClose}
      backdropStyle={{
        backgroundColor: 'rgba(13, 18, 28, 0.74)',
        backdropFilter: 'blur(18px)',
      }}
    >
      <div
        className="relative w-full max-w-md rounded-[32px] p-6 sm:p-8 text-center shadow-2xl my-auto max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto"
        style={{
          backgroundColor: 'var(--marsa-surface-elevated)',
          border: '1px solid var(--marsa-border-strong)',
          color: 'var(--marsa-ink)',
        }}
      >
        {/* Top Header Row */}
        <div className="flex items-center justify-between gap-2 mb-4">
          <span className="w-10 shrink-0" aria-hidden="true" />
          <p
            className="text-xs font-medium"
            style={{ color: 'var(--marsa-ink-muted)' }}
          >
            وقفة ٥ ثواني قبل التدوير في الريلز
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق الوقفة"
            className="min-w-10 min-h-10 shrink-0 rounded-full flex items-center justify-center cursor-pointer transition-colors"
            style={{
              backgroundColor: 'var(--marsa-surface-soft)',
              color: 'var(--marsa-ink-secondary)',
            }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Breathing Circle */}
        <div className="relative mx-auto w-44 h-44 flex items-center justify-center mb-6">
          <svg
            viewBox="0 0 148 148"
            aria-hidden="true"
            className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
          >
            <circle
              cx="74"
              cy="74"
              r={RING_RADIUS}
              fill="none"
              strokeWidth="2.5"
              style={{ stroke: 'var(--marsa-border)' }}
            />
            <circle
              cx="74"
              cy="74"
              r={RING_RADIUS}
              fill="none"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={strokeDashoffset}
              style={{ stroke: 'var(--marsa-orb-ring)' }}
            />
          </svg>

          <div
            className={`${done ? '' : 'marsa-one-sec-orb'} w-24 h-24 rounded-full flex items-center justify-center transition-all duration-700`}
            style={{
              background:
                'radial-gradient(circle, var(--marsa-orb-core) 0%, var(--marsa-surface-soft) 80%)',
              border: '1px solid var(--marsa-border-strong)',
              boxShadow: '0 0 36px var(--marsa-orb-core)',
            }}
          >
            <span
              className="text-sm font-semibold tabular-nums"
              style={{ color: 'var(--marsa-ink)' }}
            >
              {done ? 'هدوء' : `${secondsLeft}`}
            </span>
          </div>
        </div>

        <h2
          className="text-lg font-semibold mb-2"
          style={{ color: 'var(--marsa-ink)' }}
        >
          {phaseLabel}
        </h2>
        <p
          className="text-xs sm:text-sm leading-relaxed mb-7"
          style={{ color: 'var(--marsa-ink-muted)' }}
        >
          {done
            ? 'الراحة الحقيقية بتديك حاجة حلوة ترجع لها، مش دوامة بتخلّيك تعبان أكتر.'
            : 'ثواني بسيطة تفصل بيها بين التعب والقرار التلقائي.'}
        </p>

        {/* Actions */}
        {done ? (
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onChooseVault}
              className="min-h-12 w-full inline-flex items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold cursor-pointer transition-all active:scale-[0.99]"
              style={{
                backgroundColor: 'var(--marsa-accent)',
                color: '#fffdf9',
              }}
            >
              <Film className="w-4 h-4" />
              <span>اختار فصلة حقيقية من مِرسى</span>
            </button>

            {onChooseDuel && (
              <button
                type="button"
                onClick={onChooseDuel}
                className="min-h-11 w-full inline-flex items-center justify-center gap-2 rounded-2xl px-4 text-xs font-semibold cursor-pointer transition-all active:scale-[0.99]"
                style={{
                  backgroundColor: 'var(--marsa-accent-soft)',
                  border: '1px solid var(--marsa-border-strong)',
                  color: 'var(--marsa-ink)',
                }}
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>افتح «ده ولا ده؟» فوراً</span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setRound((r) => r + 1)}
                className="min-h-11 inline-flex items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: 'var(--marsa-surface-soft)',
                  color: 'var(--marsa-ink-secondary)',
                  border: '1px solid var(--marsa-border)',
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>نَفَس تاني</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="min-h-11 inline-flex items-center justify-center rounded-2xl px-3 text-xs font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: 'var(--marsa-surface-soft)',
                  color: 'var(--marsa-ink)',
                  border: '1px solid var(--marsa-border)',
                }}
              >
                <span>هرجع بهدوء</span>
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 px-5 rounded-full text-xs font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor: 'var(--marsa-surface-soft)',
              color: 'var(--marsa-ink-muted)',
              border: '1px solid var(--marsa-border)',
            }}
          >
            إرجاع بهدوء
          </button>
        )}
      </div>
    </MarsaModalPortal>
  );
}
