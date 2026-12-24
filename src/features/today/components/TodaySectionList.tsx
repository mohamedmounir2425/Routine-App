import React, { useState } from 'react';
import {
  Zap,
  AlertCircle,
  Clock,
  Flame,
  CheckCircle2,
  Target,
  FolderGit2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Pin,
} from 'lucide-react';
import { TodaySection, TodayItem, TodaySectionId } from '../todayTypes';
import { TodayItemCard } from './TodayItemCard';

interface TodaySectionListProps {
  sections: TodaySection[];
  onExecuteAction: (item: TodayItem) => void;
  onAddQuranPage?: (amount: number) => void;
  onEditTask?: (item: TodayItem) => void;
  onRemoveFromDay?: (item: TodayItem) => void;
  expandCompleted?: boolean;
}

const SECTION_ICONS: Record<TodaySectionId, { icon: React.FC<{ className?: string }>; color: string; badgeBg: string }> = {
  now: { icon: Zap, color: 'text-success-text', badgeBg: 'bg-success-soft text-success-text border-success-border' },
  overdue: { icon: AlertCircle, color: 'text-danger-text', badgeBg: 'bg-danger-soft text-danger-text border-danger-border' },
  scheduled: { icon: Clock, color: 'text-info-text', badgeBg: 'bg-info-soft text-info-text border-info-border' },
  selected: { icon: Pin, color: 'text-space-text', badgeBg: 'bg-space-soft text-space-text border-space-border' },
  high_priority: { icon: Flame, color: 'text-warning-text', badgeBg: 'bg-warning-soft text-warning-text border-warning-border' },
  next_actions: { icon: FolderGit2, color: 'text-info-text', badgeBg: 'bg-info-soft text-info-text border-info-border' },
  tasks: { icon: CheckSquare, color: 'text-text-secondary', badgeBg: 'bg-bg-subtle text-text-secondary border-border-default' },
  plans: { icon: Target, color: 'text-space-text', badgeBg: 'bg-space-soft text-space-text border-space-border' },
  skipped: { icon: AlertCircle, color: 'text-text-muted', badgeBg: 'bg-bg-subtle text-text-muted border-border-default' },
  completed: { icon: CheckCircle2, color: 'text-success-text', badgeBg: 'bg-success-soft text-success-text border-success-border' },
};

export const TodaySectionList: React.FC<TodaySectionListProps> = ({
  sections,
  onExecuteAction,
  onAddQuranPage,
  onEditTask,
  onRemoveFromDay,
  expandCompleted = false,
}) => {
  const [isCompletedExpanded, setIsCompletedExpanded] = useState<boolean>(false);

  return (
    <div className="space-y-6">
      {sections.map((section) => {
        const config = SECTION_ICONS[section.id] || SECTION_ICONS.tasks;
        const IconComponent = config.icon;
        const isCompletedSection = section.id === 'completed';

        return (
          <div key={section.id} className="space-y-3 animate-in fade-in duration-200">
            {/* Section Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2 min-w-0">
                <IconComponent className={`w-4 h-4 shrink-0 ${config.color}`} />
                <h3 className="text-sm sm:text-base font-bold text-text-primary font-['Tajawal'] tracking-tight truncate">
                  {section.title}
                </h3>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold border shrink-0 ${config.badgeBg}`}>
                  {section.badgeCount || section.items.length}
                </span>
              </div>

              {/* Collapsible toggle for Completed section */}
              {isCompletedSection && !expandCompleted && (
                <button
                  onClick={() => setIsCompletedExpanded((prev) => !prev)}
                  className="min-h-11 flex items-center gap-1 text-xs text-text-muted hover:text-text-primary px-3 py-1.5 rounded-xl bg-bg-subtle hover:bg-bg-surface-elevated border border-border-default cursor-pointer transition-all shrink-0"
                >
                  <span>{isCompletedExpanded ? 'طي المكتمل' : 'عرض المكتمل'}</span>
                  {isCompletedExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>

            {/* Section Items */}
            {(!isCompletedSection || isCompletedExpanded || expandCompleted) && (
              <div className="space-y-2.5">
                {section.items.map((item) => (
                  <TodayItemCard
                    key={item.id}
                    item={item}
                    onExecuteAction={onExecuteAction}
                    onAddQuranPage={onAddQuranPage}
                    onEditTask={onEditTask}
                    onRemoveFromDay={onRemoveFromDay}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
