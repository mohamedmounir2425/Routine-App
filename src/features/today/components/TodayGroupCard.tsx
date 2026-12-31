import React, { useState } from 'react';
import { ChevronDown, Clock } from 'lucide-react';
import type { PlanGroupUnit, ProjectGroupUnit } from '../todayGroupingEngine';
import type { TodayItem } from '../todayTypes';
import { TODAY_SPACE_META } from '../todaySpaceMeta';
import { TodayItemCard } from './TodayItemCard';
import { cn } from '../../../lib/utils';

export interface TodayGroupCardProps {
  ar: boolean;
  group: ProjectGroupUnit | PlanGroupUnit;
  forceExpanded?: boolean;
  activeFocusedTaskId?: string | null;
  onOpenDetail: (groupId: string) => void;
  onExecuteAction: (item: TodayItem) => void;
  onStartFocus?: (taskId: string) => void;
  onEditTask?: (item: TodayItem) => void;
  onDeferTask?: (taskId: string) => void;
  onRemoveFromDay?: (item: TodayItem) => void;
}

export const TodayGroupCard: React.FC<TodayGroupCardProps> = ({
  ar,
  group,
  forceExpanded = false,
  activeFocusedTaskId,
  onOpenDetail,
  onExecuteAction,
  onStartFocus,
  onEditTask,
  onDeferTask,
  onRemoveFromDay,
}) => {
  const [inlineExpanded, setInlineExpanded] = useState(false);
  const isExpanded = forceExpanded || inlineExpanded;
  const space = TODAY_SPACE_META[group.space];
  const SpaceIcon = space.icon;
  const allDone = group.pendingCount === 0 && group.completedCount > 0;
  const progressPct =
    group.items.length > 0
      ? Math.round((group.completedCount / group.items.length) * 100)
      : 0;

  const pendingWordAr =
    group.pendingCount === 1
      ? 'مهمة متبقية'
      : group.pendingCount === 2
        ? 'مهمتان متبقيتان'
        : group.pendingCount <= 10
          ? `${group.pendingCount} مهام متبقية`
          : `${group.pendingCount} مهمة متبقية`;

  const subtitleText = allDone
    ? ar
      ? 'أنجزت كل مهام المجموعة'
      : 'All items completed'
    : ar
      ? pendingWordAr
      : `${group.pendingCount} left`;

  return (
    <div
      className={cn(
        'rounded-2xl border overflow-hidden transition-colors font-["Tajawal"]',
        allDone
          ? 'bg-bg-subtle/60 border-border-subtle opacity-80'
          : 'bg-bg-surface border-border-default hover:border-border-strong'
      )}
    >
      {/* Main Tap Row: Body opens Detail Overlay, Chevron peeks inline */}
      <div className="flex items-stretch min-h-[64px]">
        <button
          type="button"
          onClick={() => onOpenDetail(group.id)}
          className="flex-1 min-w-0 px-3.5 py-2.5 flex items-center gap-3 text-start cursor-pointer hover:bg-bg-subtle/40 transition-colors focus-visible:outline-2 focus-visible:outline-space-primary"
        >
          <span
            className={cn(
              'grid size-9 place-items-center rounded-xl shrink-0',
              space.iconBgClass
            )}
          >
            <SpaceIcon className="size-4" strokeWidth={2} />
          </span>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2 min-w-0">
              <h4
                className={cn(
                  'text-sm font-black m-0 truncate leading-snug',
                  allDone ? 'text-text-muted line-through' : 'text-text-primary'
                )}
              >
                {group.title}
              </h4>
            </div>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] font-medium text-text-muted">
              <span>{subtitleText}</span>
              {!allDone && group.totalPendingMinutes > 0 && (
                <span
                  dir="ltr"
                  className="inline-flex items-center gap-0.5 font-mono tabular-nums text-[11px]"
                >
                  <Clock className="size-3" />
                  <span>~{group.totalPendingMinutes} د</span>
                </span>
              )}
            </div>

            {/* Subtle Progress Bar */}
            <div className="h-1 w-full max-w-[180px] rounded-full bg-bg-subtle overflow-hidden">
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-300',
                  allDone ? 'bg-emerald-500' : 'bg-space-primary'
                )}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <span
            dir="ltr"
            className={cn(
              'rounded-full px-2.5 py-0.5 text-[11px] font-mono tabular-nums font-bold shrink-0',
              allDone
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-bg-subtle text-text-secondary'
            )}
          >
            {group.completedCount}/{group.items.length}
          </span>
        </button>

        <button
          type="button"
          aria-expanded={isExpanded}
          aria-label={
            ar
              ? isExpanded
                ? `طي مهام ${group.title}`
                : `عرض مهام ${group.title}`
              : isExpanded
                ? `Collapse ${group.title}`
                : `Expand ${group.title}`
          }
          onClick={(e) => {
            e.stopPropagation();
            setInlineExpanded((v) => !v);
          }}
          className="min-w-11 min-h-11 px-2 border-s border-border-subtle grid place-items-center text-text-muted hover:text-text-primary hover:bg-bg-subtle/60 cursor-pointer transition-colors shrink-0"
        >
          <ChevronDown
            className={cn(
              'size-4 transition-transform',
              isExpanded && 'rotate-180'
            )}
          />
        </button>
      </div>

      {/* Inline Peek Drawer */}
      {isExpanded && (
        <div className="px-3 pb-3 pt-2 space-y-2 border-t border-border-subtle bg-bg-subtle/25">
          {group.items.map((item) => (
            <TodayItemCard
              key={item.id}
              item={item}
              hideSpaceBadge
              activeFocusedTaskId={activeFocusedTaskId}
              onStartFocus={onStartFocus}
              onExecuteAction={onExecuteAction}
              onEditTask={onEditTask}
              onDeferTask={onDeferTask}
              onRemoveFromDay={onRemoveFromDay}
            />
          ))}
        </div>
      )}
    </div>
  );
};
