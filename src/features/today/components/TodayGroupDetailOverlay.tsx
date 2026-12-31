import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpLeft, ChevronDown, Clock } from 'lucide-react';
import type { PlanGroupUnit, ProjectGroupUnit } from '../todayGroupingEngine';
import type { TodayItem } from '../todayTypes';
import { TODAY_SPACE_META } from '../todaySpaceMeta';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { TodayItemCard } from './TodayItemCard';
import { cn } from '../../../lib/utils';

export interface TodayGroupDetailOverlayProps {
  ar: boolean;
  group: ProjectGroupUnit | PlanGroupUnit | null;
  onClose: () => void;
  activeFocusedTaskId?: string | null;
  onExecuteAction: (item: TodayItem) => void;
  onStartFocus?: (taskId: string) => void;
  onEditTask?: (item: TodayItem) => void;
  onDeferTask?: (taskId: string) => void;
  onRemoveFromDay?: (item: TodayItem) => void;
}

export const TodayGroupDetailOverlay: React.FC<TodayGroupDetailOverlayProps> = ({
  ar,
  group,
  onClose,
  activeFocusedTaskId,
  onExecuteAction,
  onStartFocus,
  onEditTask,
  onDeferTask,
  onRemoveFromDay,
}) => {
  const navigate = useNavigate();
  const [showCompleted, setShowCompleted] = useState(false);

  if (!group) {
    return null;
  }

  const space = TODAY_SPACE_META[group.space];
  const pendingItems = group.items.filter((i) => !i.isCompleted);
  const completedItems = group.items.filter((i) => i.isCompleted);
  const progressPct =
    group.items.length > 0
      ? Math.round((group.completedCount / group.items.length) * 100)
      : 0;

  const targetRoute =
    group.kind === 'plan_group' && group.planId
      ? `/plans/roadmap/${group.planId}`
      : space.route;

  return (
    <ResponsiveOverlay
      open={Boolean(group)}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      kind="details"
      desktopVariant="side"
      title={group.title}
      description={ar ? space.labelAr : space.labelEn}
      dir={ar ? 'rtl' : 'ltr'}
    >
      <div className="space-y-4 font-['Tajawal']">
        {/* Progress Header */}
        <div className="rounded-2xl border border-border-default bg-bg-subtle/60 p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs font-bold">
            <span className="text-text-secondary">
              {pendingItems.length === 0
                ? ar
                  ? 'أنجزت كل مهام المجموعة'
                  : 'All completed'
                : ar
                  ? `${pendingItems.length} متبقية`
                  : `${pendingItems.length} remaining`}
            </span>
            <div className="flex items-center gap-2">
              {group.totalPendingMinutes > 0 && pendingItems.length > 0 && (
                <span
                  dir="ltr"
                  className="inline-flex items-center gap-1 font-mono tabular-nums text-text-muted"
                >
                  <Clock className="size-3" />
                  <span>~{group.totalPendingMinutes} د</span>
                </span>
              )}
              <span dir="ltr" className="font-mono tabular-nums text-text-primary">
                {group.completedCount}/{group.items.length}
              </span>
            </div>
          </div>
          <div className="h-1.5 rounded-full bg-bg-surface overflow-hidden">
            <div
              className={cn(
                'h-full rounded-full transition-all duration-300',
                pendingItems.length === 0 ? 'bg-emerald-500' : 'bg-space-primary'
              )}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Pending Tasks */}
        {pendingItems.length > 0 && (
          <div className="space-y-2">
            {pendingItems.map((item) => (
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

        {/* Collapsible Completed Tasks */}
        {completedItems.length > 0 && (
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={() => setShowCompleted((v) => !v)}
              className="w-full min-h-10 px-3 rounded-xl bg-bg-subtle hover:bg-bg-surface-elevated text-xs font-bold text-text-muted hover:text-text-primary flex items-center justify-between cursor-pointer transition-colors"
            >
              <span>
                {ar
                  ? `المكتمل (${completedItems.length})`
                  : `Completed (${completedItems.length})`}
              </span>
              <ChevronDown
                className={cn(
                  'size-4 transition-transform',
                  showCompleted && 'rotate-180'
                )}
              />
            </button>
            {showCompleted && (
              <div className="space-y-2">
                {completedItems.map((item) => (
                  <TodayItemCard
                    key={item.id}
                    item={item}
                    hideSpaceBadge
                    onExecuteAction={onExecuteAction}
                    onEditTask={onEditTask}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Open in Source Space */}
        <div className="pt-2 border-t border-border-subtle">
          <button
            type="button"
            onClick={() => {
              onClose();
              navigate(targetRoute);
            }}
            className="w-full min-h-11 px-4 rounded-xl border border-border-default bg-bg-subtle hover:border-space-border text-xs font-black text-text-primary inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <span>
              {ar ? `فتح في ${space.labelAr}` : `Open in ${space.labelEn}`}
            </span>
            <ArrowUpLeft className="size-4" />
          </button>
        </div>
      </div>
    </ResponsiveOverlay>
  );
};
