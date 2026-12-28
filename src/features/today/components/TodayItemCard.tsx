import React from 'react';
import {
  Check,
  Clock,
  Play,
  BookOpen,
  CheckCircle2,
  Plus,
  Flame,
  AlertCircle,
  Pencil,
  Pin,
  XCircle,
} from 'lucide-react';
import { TodayItem } from '../todayTypes';
import { getSpaceTheme } from '../../../theme/spaceTheme';

interface TodayItemCardProps {
  item: TodayItem;
  onExecuteAction: (item: TodayItem) => void;
  onAddQuranPage?: (amount: number) => void;
  onEditTask?: (item: TodayItem) => void;
  onRemoveFromDay?: (item: TodayItem) => void;
}

export const TodayItemCard: React.FC<TodayItemCardProps> = ({
  item,
  onExecuteAction,
  onAddQuranPage,
  onEditTask,
  onRemoveFromDay,
}) => {
  const space = getSpaceTheme(item.space);

  // Render Time / Status badge
  const renderStatusBadge = () => {
    if (item.status === 'skipped' || item.status === 'partial') {
      return (
        <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-bg-subtle text-text-muted border border-border-default">
          {item.status === 'skipped' ? 'متخطى' : 'جزئي'}
        </span>
      );
    }
    if (item.isCompleted) {
      return (
        <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-success-soft text-success-text border border-success-border flex items-center gap-1">
          <CheckCircle2 className="w-2.5 h-2.5" />
          مكتمل ✓
        </span>
      );
    }

    if (item.timeTag === 'now') {
      return (
        <span className="px-2 py-0.5 rounded-lg text-[10px] font-black bg-success-soft text-success-text border border-success-border flex items-center gap-1 animate-pulse">
          <Clock className="w-2.5 h-2.5" />
          الآن
        </span>
      );
    }

    if (item.timeTag === 'overdue') {
      return (
        <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-danger-soft text-danger-text border border-danger-border flex items-center gap-1">
          <AlertCircle className="w-2.5 h-2.5" />
          فات الموعد
        </span>
      );
    }

    if (item.scheduledTime) {
      return (
        <span className="px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-info-soft text-info-text border border-info-border flex items-center gap-1">
          <Clock className="w-2.5 h-2.5" />
          {item.scheduledTime}
        </span>
      );
    }

    if (item.priority === 'high') {
      return (
        <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-warning-soft text-warning-text border border-warning-border flex items-center gap-1">
          <Flame className="w-2.5 h-2.5" />
          أولوية عالية
        </span>
      );
    }

    return null;
  };

  // Render Action Controls
  const renderActionControl = () => {
    // 1. Workout Session Launcher
    if (item.actionType === 'start_workout') {
      return (
        <button
          type="button"
          onClick={() => onExecuteAction(item)}
          disabled={item.isCompleted || item.status === 'skipped' || item.actionPayload?.canStart === false}
          aria-label={item.isCompleted ? `التمرين منجز: ${item.title}` : `بدء تمرين: ${item.title}`}
          className={`min-h-11 flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs cursor-pointer transition-all focus:outline-none focus:ring-2 focus:ring-space-primary/40 ${
            item.isCompleted
              ? 'bg-bg-subtle text-text-muted border border-border-default opacity-60'
              : 'bg-info-soft hover:opacity-90 text-info-text border border-info-border hover:scale-105 active:scale-95'
          }`}
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>{item.status === 'skipped' ? 'متخطى' : item.isCompleted ? 'أُنجز التمرين ✓' : 'بدء التمرين'}</span>
        </button>
      );
    }

    // 2. Quran Quick Increment + Open
    if (item.actionType === 'open_quran') {
      return (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onAddQuranPage ? onAddQuranPage(1) : onExecuteAction(item)}
            aria-label="إضافة صفحة واحدة للورد القرآني"
            className="min-h-11 px-3 py-1.5 rounded-xl bg-success-soft hover:opacity-90 text-success-text border border-success-border text-xs font-bold flex items-center gap-1 cursor-pointer transition-all active:scale-95 focus:outline-none focus:ring-2 focus:ring-space-primary/40"
          >
            <Plus className="w-3 h-3" />
            <span>صفحة</span>
          </button>

          <button
            type="button"
            onClick={() => onAddQuranPage ? onAddQuranPage(5) : onExecuteAction(item)}
            aria-label="إضافة 5 صفحات للورد القرآني"
            className="min-h-11 px-2.5 py-1.5 rounded-xl bg-bg-subtle hover:bg-bg-surface-elevated text-text-secondary border border-border-default text-[11px] font-bold cursor-pointer transition-all active:scale-95 hidden sm:inline-flex sm:items-center focus:outline-none focus:ring-2 focus:ring-space-primary/40"
          >
            +٥
          </button>

          <button
            type="button"
            onClick={() => onExecuteAction(item)}
            aria-label="فتح الورد القرآني في مساحة العبادة"
            className="min-w-11 min-h-11 p-2 rounded-xl bg-bg-subtle hover:bg-bg-surface-elevated text-text-muted hover:text-text-primary border border-border-default flex items-center justify-center cursor-pointer transition-all focus:outline-none focus:ring-2 focus:ring-space-primary/40"
            title="فتح الورد القرآني"
          >
            <BookOpen className="w-4 h-4" />
          </button>
        </div>
      );
    }

    // 3. Project Step Completion
    if (item.actionType === 'complete_project_step') {
      return (
        <button
          type="button"
          onClick={() => onExecuteAction(item)}
          disabled={item.isCompleted}
          aria-label={`إنجاز خطوة المشروع: ${item.title}`}
          className="min-h-11 flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-warning-soft hover:opacity-90 text-warning-text border border-warning-border font-bold text-xs cursor-pointer transition-all hover:scale-105 active:scale-95 focus:outline-none focus:ring-2 focus:ring-space-primary/40 disabled:opacity-60"
        >
          <Check className="w-3.5 h-3.5" />
          <span>{item.isCompleted ? 'تمت الخطوة ✓' : 'إنجاز الخطوة'}</span>
        </button>
      );
    }

    // 3b. Finance Commitment Payment Toggle
    if (item.actionType === 'toggle_finance_commitment') {
      return (
        <button
          type="button"
          onClick={() => onExecuteAction(item)}
          aria-label={`تسجيل سداد: ${item.title}`}
          className={`min-h-11 flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs cursor-pointer transition-all focus:outline-none focus:ring-2 focus:ring-space-primary/40 ${
            item.isCompleted
              ? 'bg-success-soft text-success-text border border-success-border'
              : 'bg-bg-subtle hover:bg-space-soft text-text-primary hover:text-space-text border border-border-default hover:border-space-border'
          }`}
        >
          <Check className="w-3.5 h-3.5" />
          <span>{item.isCompleted ? 'تم السداد' : 'تسجيل السداد'}</span>
        </button>
      );
    }

    // 4. Azkar Category Launcher
    if (item.actionType === 'open_azkar') {
      return (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onExecuteAction(item)}
            disabled={item.isCompleted}
            aria-label={`فتح وقراءة: ${item.title}`}
            className={`min-h-11 flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs cursor-pointer transition-all focus:outline-none focus:ring-2 focus:ring-space-primary/40 ${
              item.isCompleted
                ? 'bg-bg-subtle text-text-muted border border-border-default opacity-60'
                : 'bg-success-soft hover:opacity-90 text-success-text border border-success-border hover:scale-105 active:scale-95'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>{item.isCompleted ? 'تم إتمام الأذكار ✓' : 'قراءة'}</span>
          </button>
        </div>
      );
    }

    // 5. Default Task / Prayer Checkbox Toggle
    return (
      <button
        type="button"
        onClick={() => onExecuteAction(item)}
        aria-label={item.isCompleted ? `إلغاء إكمال: ${item.title}` : `إكمال: ${item.title}`}
        className={`w-7 h-7 rounded-xl border flex items-center justify-center cursor-pointer transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-space-primary/40 ${
          item.isCompleted
            ? 'bg-success-base border-success-base text-on-accent shadow-sm'
            : 'border-border-strong bg-bg-subtle hover:border-success-base text-transparent hover:text-text-muted'
        }`}
      >
        <Check className={`w-4 h-4 stroke-[2.5] ${item.isCompleted ? 'text-on-accent' : 'opacity-0'}`} />
      </button>
    );
  };

  const showTaskTools =
    (item.actionType === 'toggle_task' && Boolean(onEditTask)) ||
    (Boolean(item.isSelectedForToday) && !item.isCompleted && Boolean(onRemoveFromDay));

  return (
    <div
      className={`shadow-[var(--shadow-card)] rounded-2xl p-3.5 sm:p-4 border transition-all duration-200 min-w-0 ${
        item.isCompleted
          ? 'bg-bg-subtle/70 border-border-subtle opacity-70'
          : item.timeTag === 'now'
          ? 'bg-success-soft/30 border-success-border shadow-md'
          : 'bg-bg-surface border-border-default hover:border-border-strong'
      }`}
    >
      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
          {/* Main Toggle Checkbox for tasks & prayers */}
          {(item.actionType === 'toggle_task' || item.actionType === 'log_prayer') && (
            <div className="shrink-0 pt-0.5 sm:pt-0">
              {renderActionControl()}
            </div>
          )}

          <div className="min-w-0 flex-1 space-y-1">
            {/* Upper Chips: Space & Status */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${space.badgeBgClass} ${space.textClass} ${space.badgeBorderClass} flex items-center gap-1`}>
                <span>{space.icon}</span>
                <span>{space.label}</span>
              </span>

              {item.isSelectedForToday && !item.isCompleted && (
                <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-space-soft text-space-text border border-space-border flex items-center gap-1">
                  <Pin className="w-2.5 h-2.5" />
                  مختار ليومي
                </span>
              )}

              {renderStatusBadge()}

              {item.estimatedMinutes && !item.isCompleted && (
                <span className="text-[10px] text-text-muted">
                  {item.estimatedMinutes} د
                </span>
              )}

              {item.categoryLabel && (
                <span className="text-[10px] text-text-muted truncate max-w-[150px]">
                  {item.categoryLabel}
                </span>
              )}
            </div>

            {/* Title & Subtitle */}
            <div className="min-w-0">
              <h4
                className={`text-sm sm:text-base font-bold font-['Tajawal'] truncate ${
                  item.isCompleted ? 'text-text-muted line-through' : 'text-text-primary'
                }`}
              >
                {item.title}
              </h4>
              {item.subtitle && (
                <p className="text-xs text-text-muted truncate mt-0.5">
                  {item.subtitle}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Right Action Control (Workout launcher, Quran pages, Project step) */}
        {item.actionType !== 'toggle_task' && item.actionType !== 'log_prayer' && (
          <div className="shrink-0">
            {renderActionControl()}
          </div>
        )}
      </div>
      {showTaskTools && (
        <div className="today-task-tools flex items-center gap-3 flex-wrap">
          {item.actionType === 'toggle_task' && onEditTask && (
            <button type="button" onClick={() => onEditTask(item)} aria-label={`تعديل: ${item.title}`}>
              <Pencil size={13} /> تعديل الموعد والتفاصيل
            </button>
          )}
          {item.isSelectedForToday && !item.isCompleted && onRemoveFromDay && (
            <button
              type="button"
              onClick={() => onRemoveFromDay(item)}
              aria-label={`إزالة من يومي: ${item.title}`}
            >
              <XCircle size={13} /> إزالة من يومي
            </button>
          )}
        </div>
      )}
    </div>
  );
};
