import React, { useMemo } from 'react';
import { Check, ExternalLink, Phone } from 'lucide-react';
import { cn } from '../../../lib/utils';
import type { LifeTask, WorkCustomFieldDef } from '../../../types';
import { getPopulatedCustomFieldBadges } from './workCustomFields';

interface WorkCustomFieldBadgesProps {
  task: Pick<LifeTask, 'customFieldValues' | 'estimatedMinutes' | 'actualMinutes'>;
  fields: WorkCustomFieldDef[];
  dir?: 'ltr' | 'rtl';
  maxVisible?: number;
  compact?: boolean;
  className?: string;
}

export const WorkCustomFieldBadges: React.FC<WorkCustomFieldBadgesProps> = ({
  task,
  fields,
  dir = 'rtl',
  maxVisible = 3,
  compact = false,
  className,
}) => {
  const items = useMemo(
    () => getPopulatedCustomFieldBadges(task, fields, dir),
    [task, fields, dir]
  );

  if (items.length === 0) return null;

  const visible = items.slice(0, maxVisible);
  const overflow = items.slice(maxVisible);
  const baseChip = cn(
    'inline-flex items-center gap-1 rounded-[var(--cu-radius-xs)] border max-w-full min-w-0 truncate',
    compact ? 'h-[20px] px-1.5 text-[10px]' : 'h-[22px] px-1.5 text-[10.5px]'
  );

  return (
    <div className={cn('flex flex-wrap items-center gap-1 min-w-0', className)}>
      {visible.map((item) => {
        if (item.type === 'dropdown' && item.color) {
          return (
            <span
              key={item.fieldId}
              title={item.title}
              className={cn(
                baseChip,
                'border-transparent font-semibold text-white'
              )}
              style={{ backgroundColor: item.color }}
            >
              <span dir="auto" className="truncate max-w-[96px]">
                {item.display}
              </span>
            </span>
          );
        }

        if (item.isChecked) {
          return (
            <span
              key={item.fieldId}
              title={item.title}
              className={cn(
                baseChip,
                'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold'
              )}
            >
              <Check className="w-2.5 h-2.5 shrink-0" strokeWidth={2.5} />
              <span dir="auto" className="truncate max-w-[96px]">
                {item.display}
              </span>
            </span>
          );
        }

        if (item.href) {
          return (
            <a
              key={item.fieldId}
              href={item.href}
              target={item.linkKind === 'url' ? '_blank' : undefined}
              rel={item.linkKind === 'url' ? 'noopener noreferrer' : undefined}
              onClick={(e) => e.stopPropagation()}
              title={item.title}
              dir="ltr"
              className={cn(
                baseChip,
                'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-accent)] hover:bg-[var(--cu-accent-soft)] font-medium transition-colors'
              )}
            >
              {item.linkKind === 'url' ? (
                <ExternalLink className="w-2.5 h-2.5 shrink-0" />
              ) : (
                <Phone className="w-2.5 h-2.5 shrink-0" />
              )}
              <span className="truncate max-w-[100px]">{item.display}</span>
            </a>
          );
        }

        if (item.isNumeric) {
          return (
            <span
              key={item.fieldId}
              title={item.title}
              className={cn(
                baseChip,
                item.isFormula
                  ? 'border-[var(--cu-accent)]/30 bg-[var(--cu-accent-soft)]/50 text-[var(--cu-text-primary)]'
                  : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-primary)]'
              )}
            >
              {item.isFormula && (
                <span className="text-[8.5px] font-mono font-bold text-[var(--cu-accent)] shrink-0">
                  fx
                </span>
              )}
              <span dir="auto" className="text-[var(--cu-text-muted)] truncate max-w-[56px]">
                {item.fieldName}:
              </span>
              <span className="font-mono font-bold tabular-nums shrink-0">
                {item.display}
              </span>
            </span>
          );
        }

        return (
          <span
            key={item.fieldId}
            title={item.title}
            className={cn(
              baseChip,
              'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)]'
            )}
          >
            <span dir="auto" className="truncate max-w-[100px]">
              {item.display}
            </span>
          </span>
        );
      })}

      {overflow.length > 0 && (
        <span
          title={overflow.map((o) => o.title).join('\n')}
          className={cn(
            baseChip,
            'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-muted)] font-mono shrink-0'
          )}
        >
          +{overflow.length}
        </span>
      )}
    </div>
  );
};
