import React from 'react';
import {
  BookOpen,
  CalendarArrowUp,
  Check,
  Clock,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Undo2,
  XCircle,
} from 'lucide-react';
import type { TodayItem } from '../todayTypes';
import { TODAY_SPACE_META } from '../todaySpaceMeta';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { cn } from '../../../lib/utils';

interface TodayItemCardProps {
  item: TodayItem;
  hideSpaceBadge?: boolean;
  activeFocusedTaskId?: string | null;
  onStartFocus?: (taskId: string) => void;
  onCompleteAzkar?: (categoryKey: 'morning' | 'evening', isCompleted: boolean) => void;
  onExecuteAction: (item: TodayItem) => void;
  onAddQuranPage?: (amount: number) => void;
  onEditTask?: (item: TodayItem) => void;
  onDeferTask?: (taskId: string) => void;
  onRemoveFromDay?: (item: TodayItem) => void;
}

export const TodayItemCard: React.FC<TodayItemCardProps> = ({
  item,
  hideSpaceBadge = false,
  activeFocusedTaskId,
  onStartFocus,
  onCompleteAzkar,
  onExecuteAction,
  onAddQuranPage,
  onEditTask,
  onDeferTask,
  onRemoveFromDay,
}) => {
  const space = TODAY_SPACE_META[item.space];
  const SpaceIcon = space.icon;

  // Strictly at most 1 secondary chip beside the space pill
  const renderMetaChip = () => {
    if (item.status === 'skipped' || item.status === 'partial') {
      return (
        <span className="px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-bg-subtle text-text-muted border border-border-default">
          {item.status === 'skipped' ? 'متخطى' : 'جزئي'}
        </span>
      );
    }
    if (item.isCompleted) return null;
    if (item.scheduledTime) {
      return (
        <span
          dir="ltr"
          className="inline-flex items-center gap-1 text-[10.5px] font-mono tabular-nums font-bold text-text-muted"
        >
          <Clock className="size-3" />
          <span>{item.scheduledTime}</span>
        </span>
      );
    }
    if (item.estimatedMinutes) {
      return (
        <span className="text-[10.5px] font-mono tabular-nums font-bold text-text-muted">
          {item.estimatedMinutes} د
        </span>
      );
    }
    if (item.timeTag === 'now') {
      return (
        <span className="px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-success-soft text-success-text">
          الآن
        </span>
      );
    }
    return null;
  };

  const renderTrailingAction = () => {
    if (item.actionType === 'start_workout') {
      return (
        <button
          type="button"
          onClick={() => onExecuteAction(item)}
          disabled={item.isCompleted || item.status === 'skipped' || item.actionPayload?.canStart === false}
          className={cn(
            'min-h-11 px-3 rounded-xl font-bold text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors',
            item.isCompleted
              ? 'bg-bg-subtle text-text-muted border border-border-default opacity-60'
              : 'bg-info-soft text-info-text border border-info-border hover:opacity-90'
          )}
        >
          {item.isCompleted ? <Check className="size-3.5" /> : <Play className="size-3.5 fill-current" />}
          <span>{item.isCompleted ? 'أُنجز' : 'ابدأ'}</span>
        </button>
      );
    }

    if (item.actionType === 'open_quran') {
      return (
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => (onAddQuranPage ? onAddQuranPage(1) : onExecuteAction(item))}
            aria-label="إضافة صفحة واحدة"
            className="min-h-11 px-3 rounded-xl bg-success-soft text-success-text border border-success-border text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="size-3.5" />
            <span>صفحة</span>
          </button>
          <button
            type="button"
            onClick={() => onExecuteAction(item)}
            aria-label="فتح الورد القرآني"
            className="min-w-11 min-h-11 rounded-xl bg-bg-subtle text-text-muted hover:text-text-primary border border-border-default grid place-items-center cursor-pointer"
          >
            <BookOpen className="size-4" />
          </button>
        </div>
      );
    }

    if (item.actionType === 'complete_project_step') {
      return (
        <button
          type="button"
          onClick={() => onExecuteAction(item)}
          disabled={item.isCompleted}
          className="min-h-11 px-3 rounded-xl bg-warning-soft text-warning-text border border-warning-border font-bold text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
        >
          <Check className="size-3.5" />
          <span>{item.isCompleted ? 'تم' : 'إنجاز'}</span>
        </button>
      );
    }

    if (item.actionType === 'toggle_finance_commitment') {
      return (
        <button
          type="button"
          onClick={() => onExecuteAction(item)}
          className={cn(
            'min-h-11 px-3 rounded-xl font-bold text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer border transition-colors',
            item.isCompleted
              ? 'bg-success-soft text-success-text border-success-border'
              : 'bg-bg-subtle text-text-primary border-border-default hover:border-space-border'
          )}
        >
          <Check className="size-3.5" />
          <span>{item.isCompleted ? 'مدفوع' : 'سداد'}</span>
        </button>
      );
    }

    if (item.actionType === 'open_azkar') {
      const cat =
        item.sourceId === 'morning' || item.sourceId === 'evening' ? item.sourceId : null;
      return (
        <div className="flex items-center gap-1 shrink-0">
          {cat && onCompleteAzkar && (
            <button
              type="button"
              onClick={() => onCompleteAzkar(cat, item.isCompleted)}
              className={cn(
                'min-h-11 px-3 rounded-xl font-bold text-xs inline-flex items-center gap-1 cursor-pointer border',
                item.isCompleted
                  ? 'bg-bg-subtle text-text-muted border-border-default hover:text-text-primary'
                  : 'bg-success-soft text-success-text border-success-border hover:opacity-90'
              )}
            >
              {item.isCompleted ? <Undo2 className="size-3.5" /> : <Check className="size-3.5" />}
              <span>{item.isCompleted ? 'تراجع' : 'أتممتها'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onExecuteAction(item)}
            aria-label={`قراءة ${item.title}`}
            className="min-w-11 min-h-11 rounded-xl font-bold text-xs grid place-items-center cursor-pointer border bg-bg-subtle text-text-muted hover:text-text-primary border-border-default"
          >
            <BookOpen className="size-4" />
          </button>
        </div>
      );
    }

    if (item.actionType === 'log_learning') {
      return (
        <button
          type="button"
          onClick={() => onExecuteAction(item)}
          disabled={item.isCompleted}
          className={cn(
            'min-h-11 px-3 rounded-xl font-bold text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer border',
            item.isCompleted
              ? 'bg-bg-subtle text-text-muted border-border-default opacity-60'
              : 'bg-space-soft text-space-text border-space-border hover:opacity-90'
          )}
        >
          <Check className="size-3.5" />
          <span>{item.isCompleted ? 'تم' : 'سجّل'}</span>
        </button>
      );
    }

    return null;
  };

  const isToggleable = item.actionType === 'toggle_task' || item.actionType === 'log_prayer';
  const showFocusButton =
    item.actionType === 'toggle_task' &&
    item.type === 'work_task' &&
    !item.isCompleted &&
    Boolean(onStartFocus) &&
    activeFocusedTaskId !== item.sourceId;
  const metaChip = renderMetaChip();
  const showMetaRow = !hideSpaceBadge || Boolean(metaChip);
  const showMenu =
    (item.actionType === 'toggle_task' && (Boolean(onEditTask) || Boolean(onDeferTask))) ||
    (Boolean(item.isSelectedForToday) && !item.isCompleted && Boolean(onRemoveFromDay));

  return (
    <div
      className={cn(
        'rounded-2xl border px-3 py-2.5 sm:px-3.5 sm:py-3 flex items-center justify-between gap-2 transition-colors min-w-0 font-["Tajawal"]',
        item.isCompleted
          ? 'bg-bg-subtle/60 border-border-subtle opacity-65'
          : 'bg-bg-surface border-border-default hover:border-border-strong'
      )}
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {isToggleable && (
          <button
            type="button"
            onClick={() => onExecuteAction(item)}
            aria-label={item.isCompleted ? `إلغاء إكمال: ${item.title}` : `إكمال: ${item.title}`}
            className="min-w-11 min-h-11 -ms-1.5 grid place-items-center shrink-0 cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-space-primary"
          >
            <span
              className={cn(
                'size-6 rounded-lg border flex items-center justify-center transition-colors',
                item.isCompleted
                  ? 'bg-success-base border-success-base text-on-accent'
                  : 'border-border-strong bg-bg-subtle hover:border-success-base'
              )}
            >
              {item.isCompleted && <Check className="size-4 stroke-[2.75]" />}
            </span>
          </button>
        )}

        <div className="min-w-0 flex-1 space-y-1">
          {showMetaRow && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {!hideSpaceBadge && (
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold',
                    space.badgeClass
                  )}
                >
                  <SpaceIcon className="size-3 shrink-0" strokeWidth={2} />
                  <span>{space.labelAr}</span>
                </span>
              )}
              {metaChip}
            </div>
          )}
          <h4
            className={cn(
              'text-sm font-bold truncate m-0 leading-snug',
              item.isCompleted ? 'text-text-muted line-through' : 'text-text-primary'
            )}
          >
            {item.title}
          </h4>
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {!isToggleable && renderTrailingAction()}

        {showFocusButton && onStartFocus && (
          <button
            type="button"
            aria-label={`ابدأ تركيز: ${item.title}`}
            onClick={() => onStartFocus(item.sourceId)}
            className="min-w-11 min-h-11 grid place-items-center rounded-xl bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20 hover:opacity-90 cursor-pointer transition-opacity"
          >
            <Play className="size-3.5 fill-current" />
          </button>
        )}

        {showMenu && (
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label={`خيارات: ${item.title}`}
                className="min-w-11 min-h-11 grid place-items-center rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-subtle cursor-pointer transition-colors"
              >
                <MoreHorizontal className="size-4" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-48 p-1.5 font-['Tajawal']">
              {item.actionType === 'toggle_task' && onEditTask && (
                <button
                  type="button"
                  onClick={() => onEditTask(item)}
                  className="w-full min-h-10 px-3 rounded-lg text-xs font-bold text-text-primary hover:bg-bg-subtle flex items-center gap-2 cursor-pointer"
                >
                  <Pencil className="size-3.5 text-text-muted" />
                  <span>تعديل التفاصيل</span>
                </button>
              )}
              {item.actionType === 'toggle_task' && !item.isCompleted && onDeferTask && (
                <button
                  type="button"
                  onClick={() => onDeferTask(item.sourceId)}
                  className="w-full min-h-10 px-3 rounded-lg text-xs font-bold text-text-primary hover:bg-bg-subtle flex items-center gap-2 cursor-pointer"
                >
                  <CalendarArrowUp className="size-3.5 text-text-muted" />
                  <span>ترحيل لبكرة</span>
                </button>
              )}
              {item.isSelectedForToday && !item.isCompleted && onRemoveFromDay && (
                <button
                  type="button"
                  onClick={() => onRemoveFromDay(item)}
                  className="w-full min-h-10 px-3 rounded-lg text-xs font-bold text-danger-text hover:bg-danger-soft flex items-center gap-2 cursor-pointer"
                >
                  <XCircle className="size-3.5" />
                  <span>إزالة من يومي</span>
                </button>
              )}
            </PopoverContent>
          </Popover>
        )}
      </div>
    </div>
  );
};
