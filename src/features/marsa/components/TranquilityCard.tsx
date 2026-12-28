import { useState } from 'react';
import { Maximize2, RefreshCw } from 'lucide-react';
import {
  MARSA_SPIRITUAL_PROMPTS,
  pickNextSpiritualPrompt,
  type MarsaSpiritualPrompt,
} from '../marsaModel';
import { MarsaPoeticText } from './MarsaPoeticText';
import { RippleBeads } from './RippleBeads';

const KIND_LABEL: Record<MarsaSpiritualPrompt['kind'], string> = {
  ayah: 'آية للسكينة',
  dua: 'دعاء هادي',
  meaning: 'معنى يطمّن',
};

/**
 * كارت السكينة:
 * Short authentic Ayah/Dua/meaning in warm literary serif + gentle Ripple Beads.
 */
export interface TranquilityCardProps {
  soundEnabled?: boolean;
  compact?: boolean;
  onExpand?: () => void;
}

export function TranquilityCard({
  soundEnabled = false,
  compact = false,
  onExpand,
}: TranquilityCardProps) {
  const [prompt, setPrompt] = useState<MarsaSpiritualPrompt>(
    () => MARSA_SPIRITUAL_PROMPTS[0]
  );
  const [fading, setFading] = useState(false);

  const handleNext = () => {
    setFading(true);
    window.setTimeout(() => {
      setPrompt((prev) => pickNextSpiritualPrompt(prev.id));
      setFading(false);
    }, 180);
  };

  return (
    <section
      aria-label="كارت السكينة"
      className={`rounded-[28px] transition-colors duration-[1200ms] shadow-[0_18px_46px_-24px_rgba(0,0,0,0.4)] ${
        compact ? 'p-5 sm:p-6' : 'p-6 sm:p-9'
      }`}
      style={{
        background:
          'linear-gradient(160deg, var(--marsa-door-pressure) 0%, var(--marsa-surface) 58%)',
        border: '1px solid var(--marsa-border-strong)',
        backdropFilter: 'blur(16px)',
      }}
    >
      {/* Top quiet meta + calm switch button */}
      <div className="flex items-center justify-between gap-3 mb-6">
        <span
          className="inline-flex items-center rounded-full px-3 py-1 text-xs font-medium"
          style={{
            backgroundColor: 'var(--marsa-surface-soft)',
            color: 'var(--marsa-ink-secondary)',
            border: '1px solid var(--marsa-border)',
          }}
        >
          {KIND_LABEL[prompt.kind]}
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleNext}
            className="min-h-10 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium cursor-pointer transition-all active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--marsa-surface-soft)',
              color: 'var(--marsa-ink)',
              border: '1px solid var(--marsa-border)',
            }}
          >
            <RefreshCw className="w-3.5 h-3.5 opacity-80" />
            <span>{compact ? 'غيره' : 'معنى تاني هادي'}</span>
          </button>

          {onExpand && (
            <button
              type="button"
              onClick={onExpand}
              aria-label="توسيع كارت السكينة"
              className="min-w-10 min-h-10 rounded-full flex items-center justify-center cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--marsa-surface-soft)',
                color: 'var(--marsa-ink-secondary)',
                border: '1px solid var(--marsa-border)',
              }}
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Poetic Text (Moment #1) */}
      <div
        className={`text-center max-w-xl mx-auto ${compact ? 'min-h-[82px]' : 'min-h-[116px]'} flex flex-col items-center justify-center transition-opacity duration-300 ${
          fading ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <MarsaPoeticText
          as="blockquote"
          className={compact ? 'text-[18px] sm:text-[20px] font-normal' : 'text-[22px] sm:text-[26px] font-normal'}
        >
          <span style={{ color: 'var(--marsa-ink)' }}>{prompt.text}</span>
        </MarsaPoeticText>

        <div className="mt-3.5 flex flex-col items-center gap-1">
          <span
            className="text-xs font-medium"
            style={{ color: 'var(--marsa-ink-muted)' }}
          >
            {prompt.source}
          </span>
          {prompt.whisper && (
            <span
              className="text-xs sm:text-sm mt-1"
              style={{ color: 'var(--marsa-ink-secondary)' }}
            >
              {prompt.whisper}
            </span>
          )}
        </div>
      </div>

      {/* Subtle Divider */}
      <div
        aria-hidden="true"
        className="w-20 h-px mx-auto my-6"
        style={{ backgroundColor: 'var(--marsa-border-strong)' }}
      />

      {/* Ripple Beads */}
      <RippleBeads soundEnabled={soundEnabled} compact={compact} />
    </section>
  );
}
