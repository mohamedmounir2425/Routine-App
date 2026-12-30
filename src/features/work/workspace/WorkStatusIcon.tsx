import React from 'react';
import { cn } from '../../../lib/utils';
import type { WorkStatusCategory } from './workStatusConfig';

interface WorkStatusIconProps {
  category: WorkStatusCategory;
  color?: string;
  /** When rendered inside a solid colored status badge/pill, inherit currentColor for contrast. */
  onSolid?: boolean;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md', { outer: string; dot: string; check: string }> = {
  xs: { outer: 'w-3 h-3', dot: 'w-1 h-1', check: 'w-2 h-2' },
  sm: { outer: 'w-3.5 h-3.5', dot: 'w-1.5 h-1.5', check: 'w-2.5 h-2.5' },
  md: { outer: 'w-4 h-4', dot: 'w-1.5 h-1.5', check: 'w-2.5 h-2.5' },
};

/**
 * Canonical ClickUp 3.0 status indicator used uniformly across List, Board, Table,
 * Task Details, Status dropdowns, and the Statuses Editor.
 */
export const WorkStatusIcon: React.FC<WorkStatusIconProps> = ({
  category,
  color = '#8c92a4',
  onSolid = false,
  size = 'sm',
  className,
}) => {
  const s = SIZE_CLASSES[size];

  if (category === 'not_started') {
    return (
      <span
        aria-hidden="true"
        className={cn(
          s.outer,
          'rounded-full border-[1.75px] border-dashed inline-block shrink-0',
          className
        )}
        style={{ borderColor: onSolid ? 'currentColor' : color }}
      />
    );
  }

  if (category === 'closed') {
    return (
      <span
        aria-hidden="true"
        className={cn(
          s.outer,
          'rounded-full inline-flex items-center justify-center shrink-0',
          onSolid ? 'border-[1.75px] border-current' : 'text-white',
          className
        )}
        style={onSolid ? undefined : { backgroundColor: color }}
      >
        <svg
          viewBox="0 0 12 12"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={s.check}
        >
          <path
            d="M2.5 6.2L5 8.7L9.5 3.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }

  // active
  return (
    <span
      aria-hidden="true"
      className={cn(
        s.outer,
        'rounded-full border-[1.75px] inline-flex items-center justify-center shrink-0',
        className
      )}
      style={{ borderColor: onSolid ? 'currentColor' : color }}
    >
      <span
        className={cn(s.dot, 'rounded-full block')}
        style={{ backgroundColor: onSolid ? 'currentColor' : color }}
      />
    </span>
  );
};
