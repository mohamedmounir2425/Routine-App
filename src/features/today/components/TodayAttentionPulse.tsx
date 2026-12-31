import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import type {
  AttentionActionKind,
  TodayAttentionItem,
  TodayExecutiveBrief,
} from '../todayBriefEngine';
import { TODAY_SPACE_META } from '../todaySpaceMeta';
import { cn } from '../../../lib/utils';

export interface TodayAttentionPulseProps {
  ar: boolean;
  attention: TodayExecutiveBrief['attention'];
  busy?: boolean;
  onAction: (item: TodayAttentionItem, kind: AttentionActionKind) => void;
}

export const TodayAttentionPulse: React.FC<TodayAttentionPulseProps> = ({
  ar,
  attention,
  busy = false,
  onAction,
}) => {
  const [showAll, setShowAll] = useState(false);

  if (attention.items.length === 0) {
    return (
      <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-200 font-['Tajawal']">
        <CheckCircle2 className="size-4 shrink-0" />
        <span>{ar ? attention.calmEmptyAr : attention.calmEmptyEn}</span>
      </div>
    );
  }

  const visible = showAll ? attention.items : attention.items.slice(0, 3);
  const hiddenCount = attention.items.length - visible.length;

  return (
    <div className="rounded-2xl border border-border-default bg-bg-subtle/60 p-3 space-y-2 font-['Tajawal']">
      {visible.map((entry) => {
        const meta = TODAY_SPACE_META[entry.space];
        return (
          <div
            key={entry.id}
            className="rounded-xl border border-border-default bg-bg-surface px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
          >
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className={cn('size-2 rounded-full shrink-0', meta.dotClass)} />
                <span className="text-xs sm:text-sm font-black text-text-primary truncate">
                  {entry.title}
                </span>
              </div>
              <p className="text-[11px] font-medium text-text-muted m-0 ps-4">
                {ar ? entry.reasonAr : entry.reasonEn}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0 ps-4 sm:ps-0">
              {entry.quickActions.map((act) => (
                <button
                  key={act.kind}
                  type="button"
                  disabled={busy}
                  onClick={() => onAction(entry, act.kind)}
                  className={cn(
                    'min-h-10 px-3 rounded-xl border text-[11px] font-bold cursor-pointer transition-colors disabled:opacity-60',
                    act.tone === 'primary'
                      ? 'bg-space-soft border-space-border text-space-text hover:opacity-90'
                      : 'bg-bg-subtle border-border-default text-text-secondary hover:text-text-primary'
                  )}
                >
                  {ar ? act.labelAr : act.labelEn}
                </button>
              ))}
            </div>
          </div>
        );
      })}

      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="w-full min-h-9 rounded-xl text-[11.5px] font-bold text-space-text hover:bg-space-soft/60 cursor-pointer transition-colors"
        >
          {ar ? `عرض الكل (${attention.items.length})` : `Show all (${attention.items.length})`}
        </button>
      )}
      {showAll && attention.items.length > 3 && (
        <button
          type="button"
          onClick={() => setShowAll(false)}
          className="w-full min-h-9 rounded-xl text-[11.5px] font-bold text-text-muted hover:text-text-primary cursor-pointer"
        >
          {ar ? 'إظهار الأهم فقط' : 'Show top 3'}
        </button>
      )}
    </div>
  );
};
