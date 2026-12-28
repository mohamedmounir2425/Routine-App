import { useEffect, useRef, useState } from 'react';
import { Lock, MailOpen, Trash2 } from 'lucide-react';
import { triggerHaptic } from '../../../utils/haptics';
import { playMarsaCue } from '../marsaAudio';
import type { MarsaGoodDayLetter } from '../marsaModel';
import { MarsaPoeticText } from './MarsaPoeticText';

export interface WaxSealLetterCardProps {
  letter: MarsaGoodDayLetter;
  soundEnabled: boolean;
  onOpenLetter: (id: string) => Promise<void> | void;
  onResealLetter?: (id: string) => Promise<void> | void;
  onDeleteLetter?: (id: string) => Promise<void> | void;
  highlight?: boolean;
}

function isReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Wax-Seal Envelope Card:
 * Sealed state: warm paper envelope with amber SVG wax seal.
 * Clicking breaks the wax seal, lifts the top flap, and slides out the letter paper
 * rendered in MarsaPoeticText (Amiri).
 */
export function WaxSealLetterCard({
  letter,
  soundEnabled,
  onOpenLetter,
  onResealLetter,
  onDeleteLetter,
  highlight = false,
}: WaxSealLetterCardProps) {
  const [opening, setOpening] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleBreakSeal = () => {
    if (opening || !letter.isSealed) return;
    playMarsaCue('envelopeOpen', soundEnabled);
    triggerHaptic([10, 30, 14]);

    if (isReducedMotion()) {
      void onOpenLetter(letter.id);
      return;
    }

    setOpening(true);
    timerRef.current = window.setTimeout(() => {
      setOpening(false);
      void onOpenLetter(letter.id);
    }, 560);
  };

  if (letter.isSealed) {
    return (
      <article
        className={`relative rounded-[24px] overflow-hidden transition-all duration-300 ${
          highlight ? 'ring-2 ring-[var(--marsa-wax-seal-highlight)]' : ''
        }`}
        style={{
          backgroundColor: 'var(--marsa-envelope-bg)',
          border: '1px solid var(--marsa-border-strong)',
          perspective: '900px',
        }}
      >
        {/* Envelope top triangular flap */}
        <div
          aria-hidden="true"
          className={`relative w-full h-24 overflow-hidden ${
            opening ? 'marsa-envelope-flap-opening' : ''
          }`}
        >
          <svg
            viewBox="0 0 400 100"
            preserveAspectRatio="none"
            className="w-full h-full block"
          >
            <polygon
              points="0,0 400,0 200,96"
              fill="var(--marsa-envelope-flap)"
              stroke="var(--marsa-border-strong)"
              strokeWidth="1.5"
            />
          </svg>
        </div>

        {/* Amber Wax Seal Button centered on the flap point */}
        <button
          type="button"
          disabled={opening}
          onClick={handleBreakSeal}
          aria-label={`فك ختم جواب: ${letter.title || 'من يوم حلو'}`}
          className={`absolute top-20 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-16 h-16 rounded-full flex items-center justify-center cursor-pointer transition-transform duration-200 hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-2 ${
            opening ? 'marsa-wax-seal-breaking' : ''
          }`}
          style={{
            background:
              'radial-gradient(circle at 34% 30%, var(--marsa-wax-seal-highlight) 0%, var(--marsa-wax-seal) 68%)',
            boxShadow:
              '0 8px 20px -6px rgba(0, 0, 0, 0.45), inset 0 2px 6px rgba(255, 255, 255, 0.25)',
            border: '2px solid rgba(255, 240, 210, 0.3)',
          }}
        >
          <svg viewBox="0 0 36 36" className="w-7 h-7" aria-hidden="true">
            <circle
              cx="18"
              cy="18"
              r="11"
              fill="none"
              stroke="rgba(255, 246, 224, 0.6)"
              strokeWidth="1.2"
              strokeDasharray="2 2"
            />
            <path
              d="M18 11 L20.4 16 L25.5 16.5 L21.6 20 L22.8 25 L18 22.2 L13.2 25 L14.4 20 L10.5 16.5 L15.6 16 Z"
              fill="rgba(255, 244, 218, 0.85)"
            />
          </svg>
        </button>

        {/* Bottom envelope caption */}
        <div className="px-5 pt-7 pb-5 text-center space-y-2">
          <div
            className="text-sm font-bold leading-snug"
            style={{ color: 'var(--marsa-ink)' }}
          >
            {letter.title || 'جواب مختوم من يوم حلو'}
          </div>
          <div
            className="text-[11px] tabular-nums"
            style={{ color: 'var(--marsa-ink-muted)' }}
          >
            مكتوب يوم {letter.writtenDate}
          </div>
          <div className="pt-1 flex items-center justify-center gap-2">
            <button
              type="button"
              disabled={opening}
              onClick={handleBreakSeal}
              className="min-h-10 inline-flex items-center gap-1.5 rounded-full px-4 text-xs font-semibold cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--marsa-surface-elevated)',
                border: '1px solid var(--marsa-border-strong)',
                color: 'var(--marsa-ink)',
              }}
            >
              <MailOpen className="w-3.5 h-3.5 opacity-80" />
              <span>{opening ? 'بيتفتح بهدوء…' : 'افك الختم'}</span>
            </button>

            {onDeleteLetter && (
              <button
                type="button"
                onClick={() => void onDeleteLetter(letter.id)}
                aria-label="حذف الجواب"
                className="min-w-10 min-h-10 rounded-full flex items-center justify-center cursor-pointer opacity-60 hover:opacity-100"
                style={{ color: 'var(--marsa-ink-muted)' }}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </article>
    );
  }

  // Opened Letter Paper
  return (
    <article
      className={`marsa-letter-paper-rising rounded-[24px] p-5 sm:p-7 space-y-4 shadow-[0_14px_32px_-20px_rgba(0,0,0,0.4)] ${
        highlight ? 'ring-2 ring-[var(--marsa-wax-seal-highlight)]' : ''
      }`}
      style={{
        backgroundColor: 'var(--marsa-letter-paper)',
        border: '1px solid var(--marsa-border-strong)',
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div
            className="text-xs font-medium"
            style={{ color: 'var(--marsa-wax-seal-highlight)' }}
          >
            {letter.title || 'من يوم حلو'}
          </div>
          <div
            className="text-[11px] tabular-nums"
            style={{ color: 'var(--marsa-ink-muted)' }}
          >
            مكتوب يوم {letter.writtenDate}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onResealLetter && (
            <button
              type="button"
              onClick={() => void onResealLetter(letter.id)}
              className="min-h-9 inline-flex items-center gap-1 rounded-full px-3 text-[11px] cursor-pointer"
              style={{
                backgroundColor: 'var(--marsa-surface-soft)',
                border: '1px solid var(--marsa-border)',
                color: 'var(--marsa-ink-muted)',
              }}
            >
              <Lock className="w-3 h-3" />
              <span>اختمه تاني</span>
            </button>
          )}

          {onDeleteLetter && (
            <button
              type="button"
              onClick={() => void onDeleteLetter(letter.id)}
              aria-label="حذف الجواب"
              className="min-w-9 min-h-9 rounded-full flex items-center justify-center cursor-pointer opacity-60 hover:opacity-100"
              style={{ color: 'var(--marsa-ink-muted)' }}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Poetic Letter Body (Moment #2) */}
      <div
        className="pt-3 border-t border-dashed"
        style={{ borderColor: 'var(--marsa-border-strong)' }}
      >
        <MarsaPoeticText as="p" className="text-[19px] sm:text-[21px]">
          <span style={{ color: 'var(--marsa-ink)' }}>{letter.body}</span>
        </MarsaPoeticText>
      </div>
    </article>
  );
}
