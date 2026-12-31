import React, { useState } from 'react';
import { BookOpen, Check, ChevronDown, Plus, Sparkles, Undo2 } from 'lucide-react';
import type { WorshipRitualsGroupUnit } from '../todayGroupingEngine';
import type { TodayItem } from '../todayTypes';
import { cn } from '../../../lib/utils';

export interface TodayWorshipRitualsBarProps {
  ar: boolean;
  group: WorshipRitualsGroupUnit;
  busy?: boolean;
  forceExpanded?: boolean;
  onExecuteAction: (item: TodayItem) => void;
  onCompleteAzkar: (categoryKey: 'morning' | 'evening', isCompleted: boolean) => void;
  onAddQuranPage: (amount: number) => void;
}

export const TodayWorshipRitualsBar: React.FC<TodayWorshipRitualsBarProps> = ({
  ar,
  group,
  busy = false,
  forceExpanded = false,
  onExecuteAction,
  onCompleteAzkar,
  onAddQuranPage,
}) => {
  const [expanded, setExpanded] = useState(false);
  const isOpen = forceExpanded || expanded;
  const allDone = group.pendingCount === 0 && group.completedCount > 0;
  const quranItem = group.items.find((i) => i.type === 'quran');

  return (
    <div
      className={cn(
        'rounded-2xl border overflow-hidden shadow-[var(--shadow-card)] font-["Tajawal"] transition-colors',
        allDone
          ? 'border-emerald-500/30 bg-bg-surface/90'
          : 'border-border-default bg-bg-surface'
      )}
    >
      {/* Collapsed Calm 1-Line Header */}
      <div className="px-3.5 py-2 flex items-center justify-between gap-2 min-h-12">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2 min-w-0 flex-1 min-h-10 text-start cursor-pointer"
        >
          <span
            className={cn(
              'grid size-7 place-items-center rounded-lg shrink-0',
              allDone
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
            )}
          >
            <Sparkles className="size-3.5" strokeWidth={2} />
          </span>
          <div className="min-w-0 flex-1">
            <span className="text-xs sm:text-sm font-black text-text-primary block truncate">
              {ar ? 'الأذكار والورد القرآني' : 'Adhkar & Quran'}
            </span>
          </div>
          <span
            dir="ltr"
            className={cn(
              'rounded-full px-2 py-0.5 text-[11px] font-mono tabular-nums font-bold shrink-0',
              allDone
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-bg-subtle text-text-secondary'
            )}
          >
            {group.completedCount}/{group.items.length}
          </span>
          <ChevronDown
            className={cn(
              'size-4 text-text-muted transition-transform shrink-0',
              isOpen && 'rotate-180'
            )}
          />
        </button>

        {quranItem && !quranItem.isCompleted && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onAddQuranPage(1)}
            aria-label={ar ? 'تسجيل صفحة قرآن' : 'Log 1 Quran page'}
            className="min-h-10 px-2.5 rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer hover:opacity-90 disabled:opacity-60"
          >
            <Plus className="size-3" />
            <span>{ar ? 'صفحة' : '1p'}</span>
          </button>
        )}
      </div>

      {/* Progressive Disclosure Expanded List */}
      {isOpen && (
        <div className="px-3 pb-3 pt-1.5 space-y-2 border-t border-border-subtle">
          {group.items.map((item) => {
            if (item.actionType === 'open_azkar' && (item.sourceId === 'morning' || item.sourceId === 'evening')) {
              const cat = item.sourceId;
              return (
                <div
                  key={item.id}
                  className={cn(
                    'rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition-colors',
                    item.isCompleted
                      ? 'bg-bg-subtle/60 border-border-subtle opacity-75'
                      : 'bg-bg-subtle/40 border-border-default'
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p
                      className={cn(
                        'text-xs sm:text-sm font-bold m-0 truncate',
                        item.isCompleted ? 'text-text-muted line-through' : 'text-text-primary'
                      )}
                    >
                      {item.title}
                    </p>
                    {item.timeTag === 'now' && !item.isCompleted && (
                      <span className="text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300">
                        {ar ? 'وقتها الآن' : 'Active now'}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onCompleteAzkar(cat, item.isCompleted)}
                      className={cn(
                        'min-h-10 px-2.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-60',
                        item.isCompleted
                          ? 'bg-bg-surface border-border-default text-text-muted hover:text-text-primary'
                          : 'bg-emerald-500/14 border-emerald-500/35 text-emerald-700 dark:text-emerald-300 hover:opacity-90'
                      )}
                    >
                      {item.isCompleted ? (
                        <>
                          <Undo2 className="size-3" />
                          <span>{ar ? 'تراجع' : 'Undo'}</span>
                        </>
                      ) : (
                        <>
                          <Check className="size-3.5 stroke-[2.5]" />
                          <span>{ar ? 'أتممتها' : 'Done'}</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      aria-label={ar ? `قراءة ${item.title}` : `Read ${item.title}`}
                      onClick={() => onExecuteAction(item)}
                      className="min-w-10 min-h-10 grid place-items-center rounded-xl border border-border-default bg-bg-surface text-text-muted hover:text-text-primary cursor-pointer"
                    >
                      <BookOpen className="size-3.5" />
                    </button>
                  </div>
                </div>
              );
            }

            if (item.actionType === 'open_quran') {
              const pagesRead = Number(item.actionPayload?.pagesRead ?? 0);
              const targetPages = Number(item.actionPayload?.targetPages ?? 10);
              return (
                <div
                  key={item.id}
                  className={cn(
                    'rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition-colors',
                    item.isCompleted
                      ? 'bg-bg-subtle/60 border-border-subtle opacity-75'
                      : 'bg-bg-subtle/40 border-border-default'
                  )}
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p
                      className={cn(
                        'text-xs sm:text-sm font-bold m-0 truncate',
                        item.isCompleted ? 'text-text-muted line-through' : 'text-text-primary'
                      )}
                    >
                      {item.title}
                    </p>
                    <p dir="ltr" className="text-[11px] font-mono tabular-nums text-text-muted m-0 text-start">
                      {pagesRead}/{targetPages} {ar ? 'صفحة' : 'pages'}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onAddQuranPage(1)}
                      className="min-h-10 px-2.5 rounded-xl bg-emerald-500/14 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold inline-flex items-center gap-0.5 cursor-pointer disabled:opacity-60"
                    >
                      <Plus className="size-3" />
                      <span>{ar ? '١' : '1'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onAddQuranPage(2)}
                      className="min-h-10 px-2.5 rounded-xl bg-bg-surface border border-border-default text-text-primary text-[11px] font-bold inline-flex items-center gap-0.5 cursor-pointer disabled:opacity-60"
                    >
                      <Plus className="size-3" />
                      <span>{ar ? '٢' : '2'}</span>
                    </button>
                    <button
                      type="button"
                      aria-label={ar ? 'فتح الورد القرآني' : 'Open Quran'}
                      onClick={() => onExecuteAction(item)}
                      className="min-w-10 min-h-10 grid place-items-center rounded-xl border border-border-default bg-bg-surface text-text-muted hover:text-text-primary cursor-pointer"
                    >
                      <BookOpen className="size-3.5" />
                    </button>
                  </div>
                </div>
              );
            }

            // Worship courses / tasks
            return (
              <div
                key={item.id}
                className={cn(
                  'rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition-colors',
                  item.isCompleted
                    ? 'bg-bg-subtle/60 border-border-subtle opacity-75'
                    : 'bg-bg-subtle/40 border-border-default'
                )}
              >
                <div className="min-w-0 flex-1">
                  <p
                    className={cn(
                      'text-xs sm:text-sm font-bold m-0 truncate',
                      item.isCompleted ? 'text-text-muted line-through' : 'text-text-primary'
                    )}
                  >
                    {item.title}
                  </p>
                  {item.categoryLabel && (
                    <span className="text-[10.5px] font-medium text-text-muted block truncate">
                      {item.categoryLabel}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  disabled={busy || (item.actionType === 'log_learning' && item.isCompleted)}
                  onClick={() => onExecuteAction(item)}
                  className={cn(
                    'min-h-10 px-3 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-60',
                    item.isCompleted
                      ? 'bg-bg-surface border-border-default text-text-muted'
                      : 'bg-space-soft border-space-border text-space-text hover:opacity-90'
                  )}
                >
                  <Check className="size-3.5" />
                  <span>
                    {item.isCompleted
                      ? ar
                        ? 'تم'
                        : 'Done'
                      : item.actionType === 'log_learning'
                        ? ar
                          ? 'سجّل +١'
                          : '+1'
                        : ar
                          ? 'إنجاز'
                          : 'Done'}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
