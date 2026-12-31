import React from 'react';
import NumberFlow from '@number-flow/react';
import {
  Activity,
  FolderKanban,
  GraduationCap,
  Hash,
  Minus,
  Pencil,
  Plus,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import type { GoalTarget } from '../../../types';
import type { TargetLiveProgress } from '../../../db/goalCrossSpaceBridge';
import { incrementGoalTargetValue } from '../../../db/goalTargetsQueries';
import { celebrateCalmly } from '../../../utils/celebrate';
import { cn } from '../../../lib/utils';

export interface GoalTargetRowProps {
  target: GoalTarget;
  resolved: TargetLiveProgress;
  compact?: boolean;
  readOnly?: boolean;
  onIncrement?: (target: GoalTarget, delta: number) => Promise<void>;
  onEdit?: (target: GoalTarget) => void;
  onUpdated?: () => void;
}

const KIND_META: Record<
  GoalTarget['kind'],
  { label: string; icon: LucideIcon; fillClass: string; iconBg: string }
> = {
  number: {
    label: 'رقم',
    icon: Hash,
    fillClass: 'bg-space-primary',
    iconBg: 'bg-space-soft text-space-text',
  },
  currency: {
    label: 'مالي',
    icon: Wallet,
    fillClass: 'bg-amber-500',
    iconBg: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
  },
  linked_project: {
    label: 'مشروع',
    icon: FolderKanban,
    fillClass: 'bg-blue-500',
    iconBg: 'bg-blue-500/12 text-blue-600 dark:text-blue-400',
  },
  linked_learning: {
    label: 'تعلم',
    icon: GraduationCap,
    fillClass: 'bg-indigo-500',
    iconBg: 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-400',
  },
  habit_signal: {
    label: 'عادة',
    icon: Activity,
    fillClass: 'bg-emerald-500',
    iconBg: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
  },
};

function formatReadout(target: GoalTarget, resolved: TargetLiveProgress): string {
  if (target.kind === 'currency') {
    const cur = target.currency || 'ج.م';
    return `${Math.round(resolved.current).toLocaleString('en-US')} / ${Math.round(resolved.target).toLocaleString('en-US')} ${cur}`;
  }
  if (target.kind === 'number') {
    const unit = target.unit ? ` ${target.unit}` : '';
    return `${resolved.current} / ${resolved.target}${unit}`;
  }
  return `${resolved.current} / ${resolved.target}`;
}

export const GoalTargetRow: React.FC<GoalTargetRowProps> = ({
  target,
  resolved,
  compact = false,
  readOnly = false,
  onIncrement,
  onEdit,
  onUpdated,
}) => {
  const meta = KIND_META[target.kind];
  const Icon = meta.icon;
  const isManual = target.kind === 'number' || target.kind === 'currency';
  const showPlusFive = target.kind === 'number' && target.targetValue >= 50;

  const handleIncrement = async (e: React.MouseEvent, delta: number) => {
    e.stopPropagation();
    if (readOnly) return;
    if (onIncrement) {
      await onIncrement(target, delta);
      onUpdated?.();
      return;
    }
    const updated = await incrementGoalTargetValue(target.id, delta);
    if (!updated) return;

    const reachedGoal =
      delta > 0 &&
      target.targetValue > 0 &&
      resolved.percent < 100 &&
      updated.currentValue >= updated.targetValue;

    if (reachedGoal) {
      celebrateCalmly('goal');
      toast.success(`مبارك — حققت مقياس «${target.title}» بالكامل`);
    } else {
      const sign = delta > 0 ? `+${delta}` : String(delta);
      toast.success(`${sign} في «${target.title}»`, {
        action: {
          label: 'تراجع',
          onClick: () => {
            void incrementGoalTargetValue(target.id, -delta).then(() => onUpdated?.());
          },
        },
      });
    }
    onUpdated?.();
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={cn(
        'rounded-xl border border-border-subtle bg-bg-subtle/55 transition-colors hover:border-border-default',
        compact ? 'px-2.5 py-2 space-y-1.5' : 'px-3.5 py-2.5 space-y-2'
      )}
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span
            className={cn(
              'grid place-items-center rounded-lg shrink-0',
              compact ? 'size-6.5' : 'size-7.5',
              meta.iconBg
            )}
          >
            <Icon className={compact ? 'size-3.5' : 'size-4'} strokeWidth={1.9} />
          </span>
          <div className="min-w-0 flex-1">
            <div className={cn('font-bold text-text-primary truncate', compact ? 'text-[11.5px]' : 'text-xs')}>
              {target.title}
            </div>
            {!compact && (
              <div className="text-[10.5px] text-text-muted truncate">
                {resolved.subtitle || meta.label}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!readOnly && target.kind === 'number' && (
            <>
              <button
                type="button"
                aria-label={`إنقاص ${target.title}`}
                onClick={(e) => void handleIncrement(e, -1)}
                disabled={resolved.current <= 0}
                className="grid size-6.5 place-items-center rounded-md border border-border-default bg-bg-surface text-text-secondary hover:text-text-primary hover:border-border-strong disabled:opacity-40 cursor-pointer transition-colors"
              >
                <Minus className="size-3" strokeWidth={2.2} />
              </button>
              <button
                type="button"
                aria-label={`زيادة ${target.title}`}
                onClick={(e) => void handleIncrement(e, 1)}
                className="h-6.5 px-1.5 rounded-md border border-border-default bg-bg-surface text-[10.5px] font-mono font-bold text-text-primary hover:border-space-border hover:bg-space-soft hover:text-space-text inline-flex items-center gap-0.5 cursor-pointer transition-colors"
              >
                <Plus className="size-3" strokeWidth={2.2} />
                <span>1</span>
              </button>
              {showPlusFive && !compact && (
                <button
                  type="button"
                  aria-label={`زيادة 5 في ${target.title}`}
                  onClick={(e) => void handleIncrement(e, 5)}
                  className="h-6.5 px-1.5 rounded-md border border-border-default bg-bg-surface text-[10.5px] font-mono font-bold text-text-primary hover:border-space-border hover:bg-space-soft hover:text-space-text cursor-pointer transition-colors"
                >
                  +5
                </button>
              )}
            </>
          )}

          {!readOnly && target.kind === 'currency' && (
            <>
              <button
                type="button"
                onClick={(e) => void handleIncrement(e, 100)}
                className="h-6.5 px-2 rounded-md border border-border-default bg-bg-surface text-[10.5px] font-mono font-bold tabular-nums text-text-primary hover:border-amber-500/40 hover:bg-amber-500/12 hover:text-amber-700 dark:hover:text-amber-300 cursor-pointer transition-colors"
              >
                +100
              </button>
              <button
                type="button"
                onClick={(e) => void handleIncrement(e, 500)}
                className="h-6.5 px-2 rounded-md border border-border-default bg-bg-surface text-[10.5px] font-mono font-bold tabular-nums text-text-primary hover:border-amber-500/40 hover:bg-amber-500/12 hover:text-amber-700 dark:hover:text-amber-300 cursor-pointer transition-colors"
              >
                +500
              </button>
            </>
          )}

          {!isManual && (
            <span className="rounded-md bg-bg-surface border border-border-default px-1.5 py-0.5 text-[10px] font-bold text-text-muted">
              تلقائي
            </span>
          )}

          {!readOnly && onEdit && (
            <button
              type="button"
              aria-label={`تعديل مقياس ${target.title}`}
              onClick={(e) => {
                e.stopPropagation();
                onEdit(target);
              }}
              className="grid size-6.5 place-items-center rounded-md text-text-muted hover:text-text-primary hover:bg-bg-surface cursor-pointer transition-colors"
            >
              <Pencil className="size-3" strokeWidth={2} />
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div className="flex-1 h-1.5 rounded-full bg-bg-surface overflow-hidden">
          <div
            className={cn(
              'h-full rounded-full transition-all duration-300',
              resolved.percent >= 100 ? 'bg-[var(--pl-on-track)]' : meta.fillClass
            )}
            style={{ width: `${resolved.percent}%` }}
          />
        </div>
        <span className="text-[10.5px] font-mono tabular-nums text-text-muted shrink-0">
          {formatReadout(target, resolved)}
        </span>
        <NumberFlow
          value={resolved.percent}
          suffix="%"
          locales="en-US"
          className="text-[10.5px] font-mono tabular-nums font-bold text-text-primary shrink-0 w-8 text-left"
        />
      </div>
    </div>
  );
};
