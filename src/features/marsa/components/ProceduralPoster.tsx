import type { ReactNode } from 'react';
import {
  MARSA_VAULT_DURATION_LABELS,
  MARSA_VAULT_KIND_LABELS,
  generatePosterSpec,
  type MarsaVaultItem,
  type PosterMotif,
} from '../marsaModel';

export interface ProceduralPosterProps {
  item: Pick<MarsaVaultItem, 'id' | 'title' | 'kind' | 'mood' | 'duration'>;
  variant?: 'banner' | 'portrait' | 'mini';
  className?: string;
  children?: ReactNode;
  hideTitle?: boolean;
}

function PosterMotifSvg({
  motif,
  accent,
  banner,
}: {
  motif: PosterMotif;
  accent: string;
  banner: boolean;
}) {
  const viewBox = banner ? '0 0 640 340' : '0 0 320 400';

  if (motif === 'arc_sun') {
    const cx = banner ? 480 : 210;
    const cy = banner ? 235 : 195;
    const r = banner ? 120 : 88;
    return (
      <svg
        viewBox={viewBox}
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none opacity-65"
      >
        <circle cx={cx} cy={cy} r={r} fill="none" stroke={accent} strokeWidth="1.4" strokeOpacity="0.45" />
        <circle cx={cx} cy={cy} r={r * 0.68} fill={accent} fillOpacity="0.14" />
        <circle cx={cx} cy={cy} r={r * 0.36} fill={accent} fillOpacity="0.22" />
        <path
          d={
            banner
              ? `M 40 ${cy + 58} Q ${cx - 80} ${cy - 70} 610 ${cy + 40}`
              : `M 0 ${cy + 75} Q ${cx - 20} ${cy - 65} 320 ${cy + 50}`
          }
          fill="none"
          stroke={accent}
          strokeWidth="1.2"
          strokeOpacity="0.32"
        />
      </svg>
    );
  }

  if (motif === 'lantern_stars') {
    return (
      <svg
        viewBox={viewBox}
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none opacity-70"
      >
        <circle cx={banner ? 500 : 225} cy={banner ? 105 : 115} r={banner ? 38 : 34} fill={accent} fillOpacity="0.18" />
        <circle cx={banner ? 514 : 237} cy={banner ? 95 : 107} r={banner ? 32 : 28} fill="rgba(16, 20, 32, 0.55)" />
        <circle cx={banner ? 360 : 90} cy={banner ? 68 : 78} r="2.2" fill={accent} fillOpacity="0.7" />
        <circle cx={banner ? 420 : 140} cy={banner ? 140 : 155} r="1.8" fill={accent} fillOpacity="0.55" />
        <circle cx={banner ? 565 : 265} cy={banner ? 175 : 210} r="2.4" fill={accent} fillOpacity="0.65" />
        <circle cx={banner ? 260 : 62} cy={banner ? 120 : 195} r="1.6" fill={accent} fillOpacity="0.45" />
        <circle cx={banner ? 470 : 178} cy={banner ? 205 : 240} r="1.8" fill={accent} fillOpacity="0.5" />
        <circle
          cx={banner ? 500 : 225}
          cy={banner ? 105 : 115}
          r={banner ? 76 : 64}
          fill="none"
          stroke={accent}
          strokeOpacity="0.22"
          strokeDasharray="3 6"
        />
      </svg>
    );
  }

  if (motif === 'arcade_blocks') {
    const ox = banner ? 430 : 120;
    const oy = banner ? 62 : 76;
    return (
      <svg
        viewBox={viewBox}
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none opacity-60"
      >
        <rect x={ox} y={oy} width="54" height="54" rx="14" fill={accent} fillOpacity="0.16" stroke={accent} strokeOpacity="0.38" />
        <rect x={ox + 68} y={oy + 30} width="46" height="46" rx="12" fill="none" stroke={accent} strokeOpacity="0.34" />
        <rect x={ox - 46} y={oy + 68} width="64" height="64" rx="18" fill={accent} fillOpacity="0.1" stroke={accent} strokeOpacity="0.28" />
        <path
          d={`M ${ox + 34} ${oy + 118} L ${ox + 66} ${oy + 118} M ${ox + 50} ${oy + 102} L ${ox + 50} ${oy + 134}`}
          stroke={accent}
          strokeWidth="2"
          strokeLinecap="round"
          strokeOpacity="0.45"
        />
        <circle cx={ox + 128} cy={oy + 112} r="9" fill={accent} fillOpacity="0.3" />
      </svg>
    );
  }

  if (motif === 'horizon_waves') {
    return (
      <svg
        viewBox={viewBox}
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none opacity-65"
      >
        {[0, 1, 2, 3].map((i) => {
          const y = (banner ? 150 : 160) + i * 32;
          return (
            <path
              key={i}
              d={
                banner
                  ? `M -20 ${y} C 160 ${y - 28}, 360 ${y + 28}, 660 ${y - 16}`
                  : `M -20 ${y} C 90 ${y - 26}, 210 ${y + 26}, 340 ${y - 14}`
              }
              fill="none"
              stroke={accent}
              strokeWidth={i === 0 ? '1.6' : '1.1'}
              strokeOpacity={0.44 - i * 0.08}
            />
          );
        })}
        <circle
          cx={banner ? 495 : 215}
          cy={banner ? 112 : 112}
          r={banner ? 28 : 26}
          fill={accent}
          fillOpacity="0.22"
        />
      </svg>
    );
  }

  // cinema_frames
  return (
    <svg
      viewBox={viewBox}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none opacity-60"
    >
      <rect
        x={banner ? 390 : 88}
        y={banner ? 44 : 62}
        width={banner ? 190 : 176}
        height={banner ? 132 : 122}
        rx="16"
        fill="none"
        stroke={accent}
        strokeOpacity="0.34"
        transform={banner ? 'rotate(-5 485 110)' : 'rotate(-6 176 123)'}
      />
      <rect
        x={banner ? 426 : 118}
        y={banner ? 82 : 104}
        width={banner ? 170 : 156}
        height={banner ? 118 : 108}
        rx="14"
        fill={accent}
        fillOpacity="0.09"
        stroke={accent}
        strokeOpacity="0.26"
        transform={banner ? 'rotate(4 511 141)' : 'rotate(5 196 158)'}
      />
      <line
        x1="0"
        y1={banner ? 245 : 262}
        x2={banner ? 640 : 320}
        y2={banner ? 245 : 262}
        stroke={accent}
        strokeOpacity="0.2"
        strokeDasharray="6 8"
      />
    </svg>
  );
}

/**
 * Deterministic procedural editorial art poster (zero external images).
 */
export function ProceduralPoster({
  item,
  variant = 'portrait',
  className = '',
  children,
  hideTitle = false,
}: ProceduralPosterProps) {
  const spec = generatePosterSpec(item.id, item.mood, item.kind);
  const isBanner = variant === 'banner';
  const isMini = variant === 'mini';

  return (
    <div
      className={`relative overflow-hidden select-none ${
        isBanner
          ? 'min-h-[270px] sm:min-h-[320px] rounded-[28px]'
          : isMini
            ? 'aspect-[3/4] rounded-[16px]'
            : 'aspect-[4/5] rounded-t-[22px]'
      } ${className}`}
      style={{
        background: `linear-gradient(${spec.angleDeg}deg, ${spec.bgFrom} 0%, ${spec.bgTo} 100%)`,
      }}
    >
      {/* Ambient cinematic glow orb */}
      <div
        aria-hidden="true"
        className="absolute -top-12 -end-10 w-3/4 h-3/4 rounded-full blur-[46px] pointer-events-none"
        style={{
          background: `radial-gradient(circle, ${spec.glow} 0%, transparent 70%)`,
        }}
      />

      {/* Geometric SVG Motif */}
      <PosterMotifSvg motif={spec.motif} accent={spec.accent} banner={isBanner} />

      {/* Crisp bottom editorial scrim for guaranteed high-contrast text */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background: isBanner
            ? 'linear-gradient(180deg, rgba(10,12,18,0.18) 0%, rgba(10,12,18,0.38) 48%, rgba(10,12,18,0.86) 100%)'
            : 'linear-gradient(180deg, rgba(10,12,18,0.12) 0%, rgba(10,12,18,0.28) 52%, rgba(10,12,18,0.86) 100%)',
        }}
      />

      {/* Poster Content */}
      {children ? (
        <div className="relative z-10 h-full flex flex-col justify-between p-5 sm:p-7">
          {children}
        </div>
      ) : (
        <div
          className={`relative z-10 h-full flex flex-col justify-between ${
            isMini ? 'p-2.5' : 'p-4'
          }`}
        >
          {/* Top kind chip */}
          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center rounded-full font-medium ${
                isMini ? 'px-2 py-0.5 text-[9px]' : 'px-2.5 py-0.5 text-[10px]'
              }`}
              style={{
                backgroundColor: 'rgba(12, 14, 22, 0.52)',
                border: `1px solid ${spec.accent}55`,
                color: '#f8f2e7',
                backdropFilter: 'blur(6px)',
              }}
            >
              {MARSA_VAULT_KIND_LABELS[item.kind]}
            </span>

            {!isMini && (
              <span
                className="text-[10px] font-medium px-2 py-0.5 rounded-full"
                style={{
                  backgroundColor: 'rgba(12, 14, 22, 0.42)',
                  color: 'rgba(248, 242, 231, 0.85)',
                }}
              >
                {MARSA_VAULT_DURATION_LABELS[item.duration]}
              </span>
            )}
          </div>

          {/* Bottom bold editorial title */}
          {!hideTitle && (
            <div className="space-y-1">
              <div
                aria-hidden="true"
                className="h-0.5 w-7 rounded-full"
                style={{ backgroundColor: spec.accent }}
              />
              <h3
                className={`font-bold leading-snug line-clamp-3 break-words ${
                  isMini ? 'text-[10px]' : isBanner ? 'text-2xl sm:text-3xl' : 'text-sm sm:text-base'
                }`}
                style={{ color: '#fbf7ef' }}
              >
                {item.title}
              </h3>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
