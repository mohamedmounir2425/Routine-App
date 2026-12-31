import React from 'react';
import type { GoalHealthStatus } from '../../../types';
import { cn } from '../../../lib/utils';

const GOAL_HEALTH_META: Record<
  GoalHealthStatus,
  { label: string; dotClass: string; badgeClass: string }
> = {
  on_track: {
    label: 'على المسار',
    dotClass: 'bg-[var(--pl-on-track)]',
    badgeClass: 'bg-[var(--pl-on-track-soft)] text-[var(--pl-on-track)]',
  },
  at_risk: {
    label: 'يحتاج انتباه',
    dotClass: 'bg-[var(--pl-at-risk)]',
    badgeClass: 'bg-[var(--pl-at-risk-soft)] text-[var(--pl-at-risk)]',
  },
  off_track: {
    label: 'متأخر',
    dotClass: 'bg-[var(--pl-off-track)]',
    badgeClass: 'bg-[var(--pl-off-track-soft)] text-[var(--pl-off-track)]',
  },
};

export interface GoalHealthBadgeProps {
  status: GoalHealthStatus | null | undefined;
  compact?: boolean;
  className?: string;
}

export const GoalHealthBadge: React.FC<GoalHealthBadgeProps> = ({
  status,
  compact = false,
  className,
}) => {
  if (!status) return null;
  const meta = GOAL_HEALTH_META[status];
  if (!meta) return null;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full font-bold whitespace-nowrap shrink-0',
        compact ? 'px-2 py-0.5 text-[10.5px]' : 'px-2.5 py-1 text-[11px]',
        meta.badgeClass,
        className
      )}
    >
      <span className={cn('rounded-full shrink-0', compact ? 'size-1.5' : 'size-2', meta.dotClass)} aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
};
