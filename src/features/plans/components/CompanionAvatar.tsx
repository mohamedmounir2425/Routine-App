import React from 'react';
import { motion } from 'framer-motion';
import type { CompanionMood } from '../planCockpitEngine';
import { LottieOrFallback } from './LottieOrFallback';

interface CompanionAvatarProps {
  message: string;
  mood: CompanionMood;
  compact?: boolean;
}

const MOOD_ACCENT: Record<CompanionMood, { body: string; glow: string; cheek: string }> = {
  idle: { body: '#7c3aed', glow: 'rgba(124, 58, 237, 0.22)', cheek: '#fb7185' },
  focused: { body: '#0ea5e9', glow: 'rgba(14, 165, 233, 0.24)', cheek: '#fda4af' },
  celebrate: { body: '#10b981', glow: 'rgba(16, 185, 129, 0.26)', cheek: '#fbbf24' },
  cozy: { body: '#f59e0b', glow: 'rgba(245, 158, 11, 0.22)', cheek: '#fb7185' },
};

export const CompanionAvatar: React.FC<CompanionAvatarProps> = ({
  message,
  mood,
  compact = false,
}) => {
  const palette = MOOD_ACCENT[mood];
  const avatarSize = compact ? 'size-12' : 'size-14 sm:size-16';

  const svgFallback = (
    <motion.div
      className={`relative ${avatarSize} flex items-center justify-center shrink-0`}
      animate={
        mood === 'celebrate'
          ? { y: [0, -5, 0], rotate: [0, -3, 3, 0] }
          : { y: [0, -3.5, 0] }
      }
      transition={{
        duration: mood === 'celebrate' ? 2.4 : 3.6,
        repeat: Infinity,
        ease: 'easeInOut',
      }}
      aria-hidden="true"
    >
      {/* Gentle breathing halo */}
      <motion.div
        className="absolute inset-0 rounded-full"
        style={{ background: `radial-gradient(circle, ${palette.glow} 0%, transparent 72%)` }}
        animate={{ scale: [0.92, 1.14, 0.92], opacity: [0.7, 1, 0.7] }}
        transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
      />

      {/* Ofoq Compass Companion SVG */}
      <svg viewBox="0 0 64 64" className="relative z-10 w-full h-full">
        {/* Little golden compass star on top */}
        <motion.path
          d="M32 6 L34.2 12 L40 13 L34.2 14.4 L32 20 L29.8 14.4 L24 13 L29.8 12 Z"
          fill="#fbbf24"
          animate={{ scale: [0.9, 1.12, 0.9], opacity: [0.85, 1, 0.85] }}
          style={{ transformOrigin: '32px 13px' }}
          transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
        />

        {/* Rounded warm body */}
        <rect
          x="13"
          y="20"
          width="38"
          height="34"
          rx="18"
          fill={palette.body}
          opacity="0.16"
        />
        <rect
          x="15"
          y="22"
          width="34"
          height="30"
          rx="16"
          fill="var(--bg-surface-elevated)"
          stroke={palette.body}
          strokeWidth="2.5"
        />

        {/* Soft cheeks */}
        <ellipse cx="23" cy="39" rx="3.2" ry="1.8" fill={palette.cheek} opacity="0.38" />
        <ellipse cx="41" cy="39" rx="3.2" ry="1.8" fill={palette.cheek} opacity="0.38" />

        {/* Blinking eyes */}
        <motion.ellipse
          cx="26"
          cy="35"
          rx="2.2"
          ry="2.6"
          fill="var(--text-primary)"
          animate={{ scaleY: [1, 1, 1, 0.12, 1] }}
          style={{ transformOrigin: '26px 35px' }}
          transition={{ duration: 4.4, repeat: Infinity, times: [0, 0.86, 0.91, 0.95, 1] }}
        />
        <motion.ellipse
          cx="38"
          cy="35"
          rx="2.2"
          ry="2.6"
          fill="var(--text-primary)"
          animate={{ scaleY: [1, 1, 1, 0.12, 1] }}
          style={{ transformOrigin: '38px 35px' }}
          transition={{ duration: 4.4, repeat: Infinity, times: [0, 0.86, 0.91, 0.95, 1] }}
        />

        {/* Warm smile */}
        <path
          d={mood === 'celebrate' ? 'M27 40.5 Q32 46 37 40.5' : 'M28.5 41 Q32 44.2 35.5 41'}
          stroke="var(--text-primary)"
          strokeWidth="2"
          strokeLinecap="round"
          fill="none"
        />
      </svg>
    </motion.div>
  );

  return (
    <div className="flex items-center gap-3 min-w-0">
      <div className={avatarSize}>
        <LottieOrFallback
          src="/animations/companion.lottie"
          fallback={svgFallback}
          className="w-full h-full"
        />
      </div>

      {/* Speech Bubble */}
      <div className="relative rounded-2xl border border-border-default bg-bg-subtle/90 px-3.5 py-2 text-xs font-medium text-text-secondary leading-relaxed max-w-xs sm:max-w-sm">
        <span
          aria-hidden="true"
          className="absolute -start-1.5 top-1/2 -translate-y-1/2 size-2.5 rotate-45 border-s border-b border-border-default bg-bg-subtle/90"
        />
        <p className="relative z-10 m-0">{message}</p>
      </div>
    </div>
  );
};
