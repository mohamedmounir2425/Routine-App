import React, { useEffect, useState } from 'react';
import { formatElapsedTimer } from '../design/clickupTokens';

export function computeElapsedSeconds(startedAt?: string | null): number {
  if (!startedAt) return 0;
  const startMs = new Date(startedAt).getTime();
  if (!Number.isFinite(startMs)) return 0;
  return Math.max(0, Math.floor((Date.now() - startMs) / 1000));
}

interface WorkLiveElapsedTimerProps {
  startedAt?: string | null;
  fallbackSeconds?: number;
  formatter?: (seconds: number) => string;
  className?: string;
}

/**
 * Isolated 1s live timer leaf component so focus ticks never re-render
 * parent workspaces, boards, lists, or drawers.
 */
export const WorkLiveElapsedTimer: React.FC<WorkLiveElapsedTimerProps> = React.memo(
  ({ startedAt, fallbackSeconds = 0, formatter = formatElapsedTimer, className }) => {
    const [seconds, setSeconds] = useState<number>(() =>
      startedAt ? computeElapsedSeconds(startedAt) : fallbackSeconds
    );

    useEffect(() => {
      if (!startedAt) {
        setSeconds(fallbackSeconds);
        return;
      }
      const tick = () => setSeconds(computeElapsedSeconds(startedAt));
      tick();
      const id = window.setInterval(tick, 1000);
      return () => window.clearInterval(id);
    }, [startedAt, fallbackSeconds]);

    return <span className={className}>{formatter(startedAt ? seconds : fallbackSeconds)}</span>;
  }
);
WorkLiveElapsedTimer.displayName = 'WorkLiveElapsedTimer';
