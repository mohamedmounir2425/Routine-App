import { useId } from 'react';
import { cn } from '../../lib/utils';

export type AmbientPatternVariant = 'hero' | 'dots' | 'grid' | 'mesh';
export type AmbientPatternTone = 'primary' | 'secondary' | 'mixed';

export interface AmbientPatternProps {
  /**
   * - `hero` (default): Soft radial mesh glow layered beneath a vignette-masked dot grid.
   * - `dots`: Crisp subtle SVG dot-grid that fades organically toward the edges.
   * - `grid`: Delicate architectural micro-grid lines with radial edge fade.
   * - `mesh`: Pure soft radial mesh glow using primary + secondary theme accents.
   */
  variant?: AmbientPatternVariant;
  tone?: AmbientPatternTone;
  dotSpacing?: number;
  className?: string;
}

/**
 * Reusable decorative SVG pattern & radial mesh backdrop for hero sections and empty states.
 * Adapts automatically to Light & Dark modes via CSS custom properties with unique SVG IDs.
 */
export function AmbientPattern({
  variant = 'hero',
  tone = 'mixed',
  dotSpacing = 20,
  className,
}: AmbientPatternProps) {
  const rawId = useId().replace(/:/g, '');
  const patternId = `ambient-pattern-${rawId}`;
  const maskId = `ambient-mask-${rawId}`;
  const fadeGradientId = `ambient-fade-${rawId}`;

  const showMesh = variant === 'hero' || variant === 'mesh';
  const showDots = variant === 'hero' || variant === 'dots';
  const showGrid = variant === 'grid';

  const primaryGlowColor =
    tone === 'secondary' ? 'var(--secondary-accent)' : 'var(--primary)';
  const secondaryGlowColor =
    tone === 'primary' ? 'var(--primary)' : 'var(--secondary-accent)';

  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-0 overflow-hidden select-none rounded-[inherit]',
        className
      )}
    >
      {showMesh && (
        <>
          <div
            className="absolute -top-20 -end-16 h-56 w-56 rounded-full opacity-[0.14] dark:opacity-[0.20] blur-3xl"
            style={{
              background: `radial-gradient(circle, ${primaryGlowColor} 0%, transparent 72%)`,
            }}
          />
          <div
            className="absolute -bottom-24 -start-16 h-60 w-60 rounded-full opacity-[0.11] dark:opacity-[0.16] blur-3xl"
            style={{
              background: `radial-gradient(circle, ${secondaryGlowColor} 0%, transparent 72%)`,
            }}
          />
        </>
      )}

      {(showDots || showGrid) && (
        <svg
          className="absolute inset-0 h-full w-full text-foreground/[0.08] dark:text-foreground/[0.10]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            {showDots ? (
              <pattern
                id={patternId}
                width={dotSpacing}
                height={dotSpacing}
                patternUnits="userSpaceOnUse"
              >
                <circle cx={2} cy={2} r={1.15} fill="currentColor" />
              </pattern>
            ) : (
              <pattern
                id={patternId}
                width={dotSpacing * 1.4}
                height={dotSpacing * 1.4}
                patternUnits="userSpaceOnUse"
              >
                <path
                  d={`M ${dotSpacing * 1.4} 0 L 0 0 0 ${dotSpacing * 1.4}`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="0.85"
                />
              </pattern>
            )}

            <radialGradient id={fadeGradientId} cx="50%" cy="40%" r="70%">
              <stop offset="0%" stopColor="white" stopOpacity="1" />
              <stop offset="65%" stopColor="white" stopOpacity="0.55" />
              <stop offset="100%" stopColor="white" stopOpacity="0" />
            </radialGradient>

            <mask id={maskId}>
              <rect width="100%" height="100%" fill={`url(#${fadeGradientId})`} />
            </mask>
          </defs>

          <rect
            width="100%"
            height="100%"
            fill={`url(#${patternId})`}
            mask={`url(#${maskId})`}
          />
        </svg>
      )}
    </div>
  );
}
