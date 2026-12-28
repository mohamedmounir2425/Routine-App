import type { MarsaMood } from '../marsaModel';

export interface MarsaAtmosphereProps {
  mood: MarsaMood;
}

/**
 * Isolated cinematic backdrop for /marsa:
 * - Warm navy-charcoal in dark mode, warm linen paper (#F7F3EC) in light mode
 * - Smooth ~1.2s breathing radial light shift per mood
 * - Subtle inline SVG feTurbulence film grain (~2.5–3% opacity, pointer-events-none)
 */
export function MarsaAtmosphere({ mood }: MarsaAtmosphereProps) {
  return (
    <div
      data-marsa-mood={mood}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden transition-colors duration-[1200ms] ease-out"
      style={{ backgroundColor: 'var(--marsa-canvas)' }}
    >
      {/* Primary breathing mood halo */}
      <div
        className="marsa-halo-breathe absolute -top-28 -end-24 w-[440px] h-[440px] sm:w-[680px] sm:h-[680px] rounded-full blur-[95px] sm:blur-[130px] transition-[background] duration-[1200ms] ease-out"
        style={{
          background:
            'radial-gradient(circle, var(--marsa-glow-a) 0%, transparent 72%)',
        }}
      />

      {/* Secondary warm lantern / projector counter-halo */}
      <div
        className="marsa-halo-breathe-slow absolute top-[32%] -start-28 w-[380px] h-[380px] sm:w-[580px] sm:h-[580px] rounded-full blur-[90px] sm:blur-[125px] transition-[background] duration-[1200ms] ease-out"
        style={{
          background:
            'radial-gradient(circle, var(--marsa-glow-b) 0%, transparent 72%)',
        }}
      />

      {/* Soft grounding floor glow */}
      <div
        className="absolute -bottom-32 start-1/4 w-[460px] h-[420px] sm:w-[700px] sm:h-[520px] rounded-full blur-[100px] sm:blur-[140px] transition-[background] duration-[1200ms] ease-out"
        style={{
          background:
            'radial-gradient(circle, var(--marsa-glow-c) 0%, transparent 74%)',
        }}
      />

      {/* Ultra-subtle SVG Film Grain (no external images, zero layout/pointer impact) */}
      <svg
        className="absolute inset-0 w-full h-full"
        style={{ opacity: 'var(--marsa-grain-opacity)' }}
        xmlns="http://www.w3.org/2000/svg"
      >
        <filter id="marsa-film-grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.82"
            numOctaves="2"
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#marsa-film-grain)" />
      </svg>
    </div>
  );
}
