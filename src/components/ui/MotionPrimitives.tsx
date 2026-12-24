import { forwardRef, type ReactNode } from 'react';
import {
  motion,
  useReducedMotion,
  type HTMLMotionProps,
  type Transition,
  type Variants,
} from 'framer-motion';
import { cn } from '../../lib/utils';

const SMOOTH_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const TACTILE_SPRING: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 28,
  mass: 0.8,
};

export type FadeDirection = 'up' | 'down' | 'left' | 'right' | 'none';

export interface FadeInProps extends HTMLMotionProps<'div'> {
  children: ReactNode;
  direction?: FadeDirection;
  delay?: number;
  duration?: number;
  distance?: number;
}

/**
 * Smooth directional entrance primitive for headers, sections, and empty states.
 * Automatically honors OS reduced-motion preferences.
 */
export const FadeIn = forwardRef<HTMLDivElement, FadeInProps>(
  (
    {
      children,
      direction = 'up',
      delay = 0,
      duration = 0.36,
      distance = 12,
      className,
      ...props
    },
    ref
  ) => {
    const prefersReducedMotion = useReducedMotion();

    const offset = prefersReducedMotion
      ? { x: 0, y: 0 }
      : {
          x: direction === 'left' ? distance : direction === 'right' ? -distance : 0,
          y: direction === 'up' ? distance : direction === 'down' ? -distance : 0,
        };

    return (
      <motion.div
        ref={ref}
        initial={{ opacity: 0, ...offset }}
        animate={{ opacity: 1, x: 0, y: 0 }}
        transition={{
          duration: prefersReducedMotion ? 0.01 : duration,
          delay: prefersReducedMotion ? 0 : delay,
          ease: SMOOTH_EASE,
        }}
        className={className}
        {...props}
      >
        {children}
      </motion.div>
    );
  }
);
FadeIn.displayName = 'FadeIn';

export interface StaggerContainerProps extends HTMLMotionProps<'div'> {
  children: ReactNode;
  staggerDelay?: number;
  initialDelay?: number;
}

/**
 * Orchestrates smooth staggered entrance animations for child `StaggerItem` elements.
 */
export const StaggerContainer = forwardRef<HTMLDivElement, StaggerContainerProps>(
  ({ children, staggerDelay = 0.055, initialDelay = 0.03, className, ...props }, ref) => {
    const prefersReducedMotion = useReducedMotion();

    const containerVariants: Variants = {
      hidden: { opacity: 0 },
      show: {
        opacity: 1,
        transition: {
          staggerChildren: prefersReducedMotion ? 0 : staggerDelay,
          delayChildren: prefersReducedMotion ? 0 : initialDelay,
        },
      },
    };

    return (
      <motion.div
        ref={ref}
        variants={containerVariants}
        initial="hidden"
        animate="show"
        className={className}
        {...props}
      >
        {children}
      </motion.div>
    );
  }
);
StaggerContainer.displayName = 'StaggerContainer';

export interface StaggerItemProps extends HTMLMotionProps<'div'> {
  children: ReactNode;
  distance?: number;
}

/**
 * Child item inside a `StaggerContainer` for lists, feeds, and bento grids.
 */
export const StaggerItem = forwardRef<HTMLDivElement, StaggerItemProps>(
  ({ children, distance = 10, className, ...props }, ref) => {
    const prefersReducedMotion = useReducedMotion();

    const itemVariants: Variants = {
      hidden: {
        opacity: 0,
        y: prefersReducedMotion ? 0 : distance,
      },
      show: {
        opacity: 1,
        y: 0,
        transition: {
          duration: prefersReducedMotion ? 0.01 : 0.32,
          ease: SMOOTH_EASE,
        },
      },
    };

    return (
      <motion.div ref={ref} variants={itemVariants} className={className} {...props}>
        {children}
      </motion.div>
    );
  }
);
StaggerItem.displayName = 'StaggerItem';

export interface PressableCardProps extends HTMLMotionProps<'div'> {
  children: ReactNode;
  hoverLift?: boolean;
  pressScale?: number;
}

/**
 * Elevated consumer-app surface card with tactile `whileTap={{ scale: 0.97 }}` feedback.
 */
export const PressableCard = forwardRef<HTMLDivElement, PressableCardProps>(
  ({ children, hoverLift = true, pressScale = 0.97, className, ...props }, ref) => {
    const prefersReducedMotion = useReducedMotion();

    return (
      <motion.div
        ref={ref}
        whileHover={
          prefersReducedMotion || !hoverLift
            ? undefined
            : { y: -2, transition: TACTILE_SPRING }
        }
        whileTap={
          prefersReducedMotion
            ? undefined
            : { scale: pressScale, transition: TACTILE_SPRING }
        }
        className={cn(
          'relative rounded-2xl border border-border bg-card text-card-foreground shadow-[var(--shadow-card)] transition-colors hover:border-primary/35 select-none cursor-pointer',
          className
        )}
        {...props}
      >
        {children}
      </motion.div>
    );
  }
);
PressableCard.displayName = 'PressableCard';

export interface PressableProps extends HTMLMotionProps<'div'> {
  children: ReactNode;
  pressScale?: number;
}

/**
 * Lightweight tactile press wrapper (`scale: 0.97`) for custom pills, chips, and list rows.
 */
export const Pressable = forwardRef<HTMLDivElement, PressableProps>(
  ({ children, pressScale = 0.97, className, ...props }, ref) => {
    const prefersReducedMotion = useReducedMotion();

    return (
      <motion.div
        ref={ref}
        whileTap={
          prefersReducedMotion
            ? undefined
            : { scale: pressScale, transition: TACTILE_SPRING }
        }
        className={cn('select-none', className)}
        {...props}
      >
        {children}
      </motion.div>
    );
  }
);
Pressable.displayName = 'Pressable';

export interface ActiveTabIndicatorProps {
  layoutId: string;
  className?: string;
}

/**
 * Shared-layout (`layoutId`) active pill indicator for smooth sliding tabs & filter strips.
 */
export function ActiveTabIndicator({ layoutId, className }: ActiveTabIndicatorProps) {
  return (
    <motion.span
      layoutId={layoutId}
      transition={{
        type: 'spring',
        stiffness: 460,
        damping: 34,
      }}
      className={cn(
        'absolute inset-0 z-0 rounded-lg bg-card shadow-xs border border-border/70',
        className
      )}
    />
  );
}

export interface IconBadgeProps {
  children: ReactNode;
  tone?: 'primary' | 'secondary' | 'muted' | 'warning' | 'destructive';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const TONE_CLASSES: Record<NonNullable<IconBadgeProps['tone']>, string> = {
  primary: 'bg-primary/10 text-primary border-primary/15',
  secondary: 'bg-secondary-accent/12 text-secondary-accent border-secondary-accent/20',
  muted: 'bg-muted text-muted-foreground border-border',
  warning: 'bg-warning/12 text-warning border-warning/20',
  destructive: 'bg-destructive/12 text-destructive border-destructive/20',
};

const SIZE_CLASSES: Record<NonNullable<IconBadgeProps['size']>, string> = {
  sm: 'p-1.5 rounded-lg [&_svg]:size-4',
  md: 'p-2.5 rounded-xl [&_svg]:size-5',
  lg: 'p-3.5 rounded-2xl [&_svg]:size-6',
};

/**
 * Soft tinted icon container (`bg-primary/10 text-primary`) so key icons never sit bare.
 */
export function IconBadge({
  children,
  tone = 'primary',
  size = 'md',
  className,
}: IconBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center border transition-colors',
        TONE_CLASSES[tone],
        SIZE_CLASSES[size],
        className
      )}
    >
      {children}
    </span>
  );
}
