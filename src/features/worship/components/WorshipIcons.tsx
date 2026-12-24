import React from 'react';

interface IconProps {
  size?: number | string;
  strokeWidth?: number | string;
  className?: string;
}

/** Custom Mihrab / Mosque Dome SVG Icon */
export const MihrabIcon: React.FC<IconProps> = ({ size = 18, strokeWidth = 1.75, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M12 3c-3.5 2.5-6 5.5-6 9.5V21h12v-8.5C18 8.5 15.5 5.5 12 3z" />
    <path d="M9.5 21v-5.5a2.5 2.5 0 0 1 5 0V21" />
    <path d="M4 21h16" />
  </svg>
);

/** Custom Tasbeeh Beads SVG Icon */
export const TasbeehIcon: React.FC<IconProps> = ({ size = 18, strokeWidth = 1.75, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="5.5" r="2" />
    <circle cx="17.2" cy="8.5" r="2" />
    <circle cx="17.2" cy="14.5" r="2" />
    <circle cx="12" cy="17.5" r="2" />
    <circle cx="6.8" cy="14.5" r="2" />
    <circle cx="6.8" cy="8.5" r="2" />
    <path d="M12 19.5V22" />
  </svg>
);

/** Subtle Islamic 8-Point Star Corner Ornament (for serene card accents) */
export const IslamicCornerOrnament: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M32 4L39.5 24.5L60 32L39.5 39.5L32 60L24.5 39.5L4 32L24.5 24.5L32 4Z"
      stroke="currentColor"
      strokeWidth="1.2"
      opacity="0.35"
    />
    <rect
      x="17"
      y="17"
      width="30"
      height="30"
      rx="2"
      stroke="currentColor"
      strokeWidth="1.2"
      opacity="0.25"
    />
    <circle cx="32" cy="32" r="6" stroke="currentColor" strokeWidth="1.2" opacity="0.35" />
  </svg>
);

/** Subtle Geometric Lattice Watermark (unique pattern ID per instance) */
export const IslamicPatternBg: React.FC<{ className?: string; patternId?: string }> = ({
  className = 'opacity-[0.055]',
  patternId = 'worship-geo',
}) => (
  <svg
    className={`absolute inset-0 w-full h-full pointer-events-none ${className}`}
    aria-hidden="true"
  >
    <defs>
      <pattern id={patternId} width="48" height="48" patternUnits="userSpaceOnUse">
        <path
          d="M24 2L30 18L46 24L30 30L24 46L18 30L2 24L18 18Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
        />
        <circle cx="24" cy="24" r="3.5" fill="none" stroke="currentColor" strokeWidth="0.9" />
      </pattern>
    </defs>
    <rect width="100%" height="100%" fill={`url(#${patternId})`} />
  </svg>
);

/** Subtle Pointed Islamic Arch Ornament for Hero / Header accents */
export const IslamicArchOrnament: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 120 140"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M12 138V58C12 34 34 16 60 6C86 16 108 34 108 58V138"
      stroke="currentColor"
      strokeWidth="1.25"
    />
    <path
      d="M22 138V62C22 42 40 26 60 18C80 26 98 42 98 62V138"
      stroke="currentColor"
      strokeWidth="1"
      opacity="0.7"
    />
    <path
      d="M60 32L66 46L80 52L66 58L60 72L54 58L40 52L54 46Z"
      stroke="currentColor"
      strokeWidth="1.1"
      opacity="0.85"
    />
  </svg>
);
