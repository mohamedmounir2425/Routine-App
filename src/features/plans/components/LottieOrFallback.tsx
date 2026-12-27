import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { DotLottieReact } from '@lottiefiles/dotlottie-react';

const assetAvailabilityCache = new Map<string, boolean>();
const assetInflightChecks = new Map<string, Promise<boolean>>();

function checkLottieAsset(src: string): Promise<boolean> {
  if (assetAvailabilityCache.has(src)) {
    return Promise.resolve(assetAvailabilityCache.get(src) ?? false);
  }
  const existing = assetInflightChecks.get(src);
  if (existing) return existing;

  const promise = fetch(src, { method: 'HEAD' })
    .then((res) => {
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      // Reject Vite SPA HTML fallback so DotLottieReact never attempts to parse index.html
      const available = res.ok && !contentType.includes('text/html');
      assetAvailabilityCache.set(src, available);
      return available;
    })
    .catch(() => {
      assetAvailabilityCache.set(src, false);
      return false;
    })
    .finally(() => {
      assetInflightChecks.delete(src);
    });

  assetInflightChecks.set(src, promise);
  return promise;
}

interface LottieOrFallbackProps {
  src: string;
  fallback: React.ReactNode;
  className?: string;
  loop?: boolean;
  autoplay?: boolean;
}

export const LottieOrFallback: React.FC<LottieOrFallbackProps> = ({
  src,
  fallback,
  className,
  loop = true,
  autoplay = true,
}) => {
  const [available, setAvailable] = useState<boolean>(
    () => assetAvailabilityCache.get(src) ?? false
  );

  useEffect(() => {
    let active = true;
    void checkLottieAsset(src).then((ok) => {
      if (active) setAvailable(ok);
    });
    return () => {
      active = false;
    };
  }, [src]);

  if (!available) return <>{fallback}</>;

  return (
    <DotLottieReact
      src={src}
      loop={loop}
      autoplay={autoplay}
      className={className}
    />
  );
};

export const WarmStreakFlame: React.FC<{ active?: boolean; className?: string }> = ({
  active = true,
  className = 'size-5',
}) => {
  const fallback = (
    <motion.svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      aria-hidden="true"
      animate={
        active
          ? {
              scale: [1, 1.09, 0.98, 1.06, 1],
              rotate: [0, -2.5, 2, -1, 0],
            }
          : undefined
      }
      transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
    >
      <path
        d="M12.2 2.4c.5 3.1-1.1 5-2.6 6.7-1.7 1.9-3.6 3.7-3.6 6.7a6 6 0 0 0 12 0c0-3.2-2-5.4-3.7-7.7-.6-.8-1.4-2.1-2.1-5.7Z"
        fill={active ? 'url(#ofoq-flame-outer)' : 'currentColor'}
        fillOpacity={active ? 1 : 0.3}
      />
      <path
        d="M12 10.6c-.8 1.5-2.4 2.7-2.4 4.8a2.4 2.4 0 1 0 4.8 0c0-1.9-1.4-3.1-2.4-4.8Z"
        fill={active ? 'url(#ofoq-flame-inner)' : 'currentColor'}
        fillOpacity={active ? 0.95 : 0.15}
      />
      <defs>
        <linearGradient id="ofoq-flame-outer" x1="12" y1="2" x2="12" y2="22" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fbbf24" />
          <stop offset="0.55" stopColor="#f97316" />
          <stop offset="1" stopColor="#ea580c" />
        </linearGradient>
        <linearGradient id="ofoq-flame-inner" x1="12" y1="10" x2="12" y2="18" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fef3c7" />
          <stop offset="1" stopColor="#fde047" />
        </linearGradient>
      </defs>
    </motion.svg>
  );

  return (
    <LottieOrFallback
      src="/animations/streak-fire.lottie"
      fallback={fallback}
      className={className}
    />
  );
};

export const WarmTrophyBadge: React.FC<{ className?: string }> = ({ className = 'size-5' }) => {
  const fallback = (
    <motion.svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      aria-hidden="true"
      animate={{ scale: [1, 1.05, 1] }}
      transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
    >
      <path
        d="M7 4h10v5a5 5 0 0 1-10 0V4Z"
        fill="url(#ofoq-trophy-gold)"
      />
      <path
        d="M7 6H4.8a1.8 1.8 0 0 0 0 3.6H7M17 6h2.2a1.8 1.8 0 0 1 0 3.6H17"
        stroke="#f59e0b"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M12 14v3.5M8.5 19.5h7l-.8-2H9.3l-.8 2Z"
        fill="#d97706"
        stroke="#d97706"
        strokeWidth="0.8"
        strokeLinejoin="round"
      />
      <path d="M9.8 6.5h4.4" stroke="#fef3c7" strokeWidth="1.2" strokeLinecap="round" opacity="0.85" />
      <defs>
        <linearGradient id="ofoq-trophy-gold" x1="12" y1="4" x2="12" y2="14" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fde68a" />
          <stop offset="0.55" stopColor="#fbbf24" />
          <stop offset="1" stopColor="#d97706" />
        </linearGradient>
      </defs>
    </motion.svg>
  );

  return (
    <LottieOrFallback
      src="/animations/trophy.lottie"
      fallback={fallback}
      className={className}
    />
  );
};
