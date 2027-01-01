import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpLeft, Check, Play, Plus, SlidersHorizontal, Utensils } from 'lucide-react';
import type { LifeSpaceId } from '../../../types';
import type { TodaySpaceSnapshots } from '../todayTypes';
import { TODAY_SPACE_META } from '../todaySpaceMeta';
import { cn } from '../../../lib/utils';

export interface TodaySpaceBentoProps {
  ar: boolean;
  enabledSpaces: LifeSpaceId[];
  snapshots?: TodaySpaceSnapshots;
  selectedSpace: LifeSpaceId | 'all';
  busy: boolean;
  onSelectSpace: (space: LifeSpaceId | 'all') => void;
  onQuickStartAzkar: (categoryKey?: string) => void;
  onQuickAddQuranPage: () => void;
  onQuickStartWorkFocus: (taskId: string) => void;
  onOpenNutrition: () => void;
  onQuickToggleHomeTask: (taskId: string) => void;
  onQuickDepositVault: (vaultId: string, title: string, currency: string) => void;
  onQuickPayCommitment: (commitmentId: string, cycleKey: string, title: string) => void;
  onOpenSpaceQuickSheet: (space: LifeSpaceId) => void;
  onOpenPreferences: () => void;
}

const NUTRITION_LABEL: Record<'yes' | 'partial' | 'no', string> = {
  yes: 'التغذية: التزمت',
  partial: 'التغذية: جزئي',
  no: 'التغذية: غير ملتزم',
};

export const TodaySpaceBento: React.FC<TodaySpaceBentoProps> = React.memo(({
  ar,
  enabledSpaces,
  snapshots,
  selectedSpace,
  busy,
  onSelectSpace,
  onQuickStartAzkar,
  onQuickAddQuranPage,
  onQuickStartWorkFocus,
  onOpenNutrition,
  onQuickToggleHomeTask,
  onQuickDepositVault,
  onQuickPayCommitment,
  onOpenSpaceQuickSheet,
  onOpenPreferences,
}) => {
  const navigate = useNavigate();

  const orderedIds: LifeSpaceId[] = (
    ['worship', 'work', 'health', 'home', 'plans', 'finance'] as LifeSpaceId[]
  ).filter((id) => enabledSpaces.includes(id));

  if (orderedIds.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border-strong bg-bg-surface p-6 text-center space-y-3 font-['Tajawal']">
        <p className="text-xs font-bold text-text-muted m-0">
          {ar ? 'كل المساحات مخفية حالياً.' : 'All spaces are currently hidden.'}
        </p>
        <button
          type="button"
          onClick={onOpenPreferences}
          className="min-h-11 px-4 rounded-xl bg-space-primary text-space-primary-fg text-xs font-black cursor-pointer"
        >
          {ar ? 'تخصيص شاشة اليوم' : 'Customize Today'}
        </button>
      </div>
    );
  }

  return (
    <section aria-label={ar ? 'مساحات حياتك' : 'Your life spaces'} className="space-y-3 font-['Tajawal']">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <h2 className="text-sm font-black text-text-primary m-0">
          {ar ? 'مساحاتك الحية' : 'Your spaces'}
        </h2>
        {selectedSpace !== 'all' && (
          <button
            type="button"
            onClick={() => onSelectSpace('all')}
            className="min-h-8 px-2.5 rounded-lg text-xs font-bold text-space-text hover:bg-space-soft cursor-pointer transition-colors"
          >
            {ar ? 'عرض الكل' : 'Show all'}
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
        {orderedIds.map((spaceId) => {
          const meta = TODAY_SPACE_META[spaceId];
          const Icon = meta.icon;
          const isSelected = selectedSpace === spaceId;

          let topBadge: React.ReactNode = null;
          let statusLine = '';
          let actionNode: React.ReactNode = null;

          if (spaceId === 'worship') {
            const w = snapshots?.worship;
            topBadge = w ? (
              <div className="flex items-center gap-1" dir="ltr">
                {w.prayerDots.map((dot) => (
                  <span
                    key={dot.code}
                    className={cn(
                      'size-1.5 rounded-full',
                      dot.done ? 'bg-emerald-500' : 'bg-border-strong'
                    )}
                  />
                ))}
              </div>
            ) : null;
            statusLine = w?.activeCourse
              ? `${w.activeCourse.title} (${w.activeCourse.completedUnits}/${w.activeCourse.totalUnits})`
              : w
                ? `${w.quranPagesToday}/${w.quranDailyTarget} ${ar ? 'صفحات اليوم' : 'pages'}`
                : ar
                  ? 'الصلوات والأذكار والقرآن'
                  : 'Prayers & Quran';
            actionNode = (
              <button
                type="button"
                disabled={busy}
                onClick={(e) => {
                  e.stopPropagation();
                  if (w && !w.azkarDone) onQuickStartAzkar(w.azkarKey);
                  else onQuickAddQuranPage();
                }}
                className="w-full min-h-10 px-2.5 rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer hover:opacity-90"
              >
                {w && !w.azkarDone ? (
                  <>
                    <Play className="size-3 fill-current" />
                    <span className="truncate">{w.azkarTitleAr || (ar ? 'الأذكار' : 'Adhkar')}</span>
                  </>
                ) : (
                  <>
                    <Plus className="size-3" />
                    <span>{ar ? 'صفحة قرآن' : '1 page'}</span>
                  </>
                )}
              </button>
            );
          } else if (spaceId === 'work') {
            const wk = snapshots?.work;
            const total = (wk?.openCount ?? 0) + (wk?.doneCount ?? 0);
            topBadge = total > 0 ? (
              <span dir="ltr" className="text-[11px] font-mono tabular-nums font-bold text-text-muted">
                {wk?.doneCount ?? 0}/{total}
              </span>
            ) : null;
            statusLine = wk?.topTask
              ? wk.topTask.title
              : ar
                ? 'لا مهام عمل متبقية اليوم'
                : 'No open work tasks';
            actionNode = (
              <button
                type="button"
                disabled={busy}
                onClick={(e) => {
                  e.stopPropagation();
                  if (wk?.topTask) onQuickStartWorkFocus(wk.topTask.id);
                  else navigate(meta.route);
                }}
                className="w-full min-h-10 px-2.5 rounded-xl bg-blue-500/12 text-blue-700 dark:text-blue-300 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer hover:opacity-90"
              >
                {wk?.topTask ? (
                  <>
                    <Play className="size-3 fill-current" />
                    <span>{ar ? 'تركيز' : 'Focus'}</span>
                  </>
                ) : (
                  <>
                    <span>{ar ? 'فتح العمل' : 'Open work'}</span>
                    <ArrowUpLeft className="size-3" />
                  </>
                )}
              </button>
            );
          } else if (spaceId === 'health') {
            const h = snapshots?.health;
            topBadge = h && h.workoutsTotal > 0 ? (
              <span dir="ltr" className="text-[11px] font-mono tabular-nums font-bold text-text-muted">
                {h.workoutsDone}/{h.workoutsTotal}
              </span>
            ) : null;
            const nutText = h?.nutritionStatus
              ? NUTRITION_LABEL[h.nutritionStatus]
              : ar
                ? 'التغذية: لم تُسجّل'
                : 'Nutrition: not logged';
            statusLine = h?.nextWorkoutTitle ? `${h.nextWorkoutTitle} · ${nutText}` : nutText;
            actionNode = (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenNutrition();
                }}
                className="w-full min-h-10 px-2.5 rounded-xl bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer hover:opacity-90"
              >
                <Utensils className="size-3" />
                <span>{ar ? 'التغذية' : 'Nutrition'}</span>
              </button>
            );
          } else if (spaceId === 'home') {
            const hm = snapshots?.home;
            topBadge =
              hm && hm.urgentShoppingCount > 0 ? (
                <span className="rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 px-2 py-0.5 text-[10px] font-bold font-mono tabular-nums">
                  {hm.urgentShoppingCount} {ar ? 'عاجل' : 'urgent'}
                </span>
              ) : hm && hm.openTasksCount > 0 ? (
                <span dir="ltr" className="text-[11px] font-mono tabular-nums font-bold text-text-muted">
                  {hm.openTasksCount}
                </span>
              ) : null;
            statusLine = hm?.topItemTitle
              ? hm.topItemTitle
              : hm && hm.urgentShoppingCount > 0
                ? `${hm.urgentShoppingCount} ${ar ? 'طلبات شراء عاجلة' : 'urgent items'}`
                : ar
                  ? 'البيت هادئ اليوم'
                  : 'Home is calm today';
            actionNode = (
              <button
                type="button"
                disabled={busy}
                onClick={(e) => {
                  e.stopPropagation();
                  if (hm?.topItemId) onQuickToggleHomeTask(hm.topItemId);
                  else navigate(meta.route);
                }}
                className="w-full min-h-10 px-2.5 rounded-xl bg-amber-500/12 text-amber-700 dark:text-amber-300 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer hover:opacity-90"
              >
                {hm?.topItemId ? (
                  <>
                    <Check className="size-3.5 stroke-[2.5]" />
                    <span>{ar ? 'إنجاز' : 'Done'}</span>
                  </>
                ) : (
                  <>
                    <span>{ar ? 'فتح المنزل' : 'Open home'}</span>
                    <ArrowUpLeft className="size-3" />
                  </>
                )}
              </button>
            );
          } else if (spaceId === 'plans') {
            const pl = snapshots?.plans;
            topBadge = pl?.idlePlan ? (
              <span className="rounded-full bg-warning-soft text-warning-text px-2 py-0.5 text-[10px] font-bold whitespace-nowrap">
                {ar ? `متوقفة ${pl.idlePlan.idleDays}ي` : `Idle ${pl.idlePlan.idleDays}d`}
              </span>
            ) : pl && pl.activeCount > 0 ? (
              <span dir="ltr" className="text-[11px] font-mono tabular-nums font-bold text-text-muted">
                {pl.avgProgress}%
              </span>
            ) : null;
            statusLine = pl?.idlePlan
              ? pl.idlePlan.title
              : pl?.topPlan
                ? `${pl.topPlan.title} (${pl.topPlan.progressPercent}%)`
                : ar
                  ? 'متابعة الأهداف النشطة'
                  : 'Track active goals';
            actionNode = (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenSpaceQuickSheet('plans');
                }}
                className="w-full min-h-10 px-2.5 rounded-xl bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer hover:opacity-90"
              >
                <span>{pl?.idlePlan ? (ar ? 'تحريك خطوة' : 'Move step') : ar ? 'متابعة سريعة' : 'Quick track'}</span>
                <SlidersHorizontal className="size-3" />
              </button>
            );
          } else {
            // finance
            const fin = snapshots?.finance;
            const vault = fin?.nearestVault;
            const due = fin?.dueCommitment;
            const vaultPct = vault
              ? Math.min(100, Math.round((vault.currentAmount / Math.max(1, vault.targetAmount)) * 100))
              : 0;
            topBadge = vault ? (
              <span dir="ltr" className="text-[11px] font-mono tabular-nums font-bold text-text-muted">
                {vaultPct}%
              </span>
            ) : due ? (
              <span className="rounded-full bg-warning-soft text-warning-text px-2 py-0.5 text-[10px] font-bold">
                {ar ? 'مستحق' : 'Due'}
              </span>
            ) : null;
            statusLine = vault
              ? `${vault.title} · ${Math.round(vault.currentAmount).toLocaleString('en-US')}/${Math.round(vault.targetAmount).toLocaleString('en-US')}`
              : due
                ? due.title
                : ar
                  ? 'الحصالات والالتزامات'
                  : 'Vaults & bills';
            actionNode = (
              <button
                type="button"
                disabled={busy}
                onClick={(e) => {
                  e.stopPropagation();
                  if (vault) onQuickDepositVault(vault.id, vault.title, vault.currency);
                  else if (due) onQuickPayCommitment(due.id, due.cycleKey, due.title);
                  else navigate(meta.route);
                }}
                className="w-full min-h-10 px-2.5 rounded-xl bg-teal-500/12 text-teal-700 dark:text-teal-300 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer hover:opacity-90"
              >
                {vault ? (
                  <>
                    <Plus className="size-3" />
                    <span dir="ltr" className="font-mono tabular-nums">
                      100 {vault.currency}
                    </span>
                  </>
                ) : due ? (
                  <>
                    <Check className="size-3.5" />
                    <span>{ar ? 'سداد' : 'Pay'}</span>
                  </>
                ) : (
                  <>
                    <span>{ar ? 'فتح الماليات' : 'Open finance'}</span>
                    <ArrowUpLeft className="size-3" />
                  </>
                )}
              </button>
            );
          }

          return (
            <div
              key={spaceId}
              role="button"
              tabIndex={0}
              aria-pressed={isSelected}
              onClick={() => onSelectSpace(isSelected ? 'all' : spaceId)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectSpace(isSelected ? 'all' : spaceId);
                }
              }}
              className={cn(
                'rounded-2xl border p-3.5 flex flex-col justify-between gap-2.5 text-start cursor-pointer transition-colors shadow-[var(--shadow-card)] min-w-0 [&:last-child:nth-child(odd)]:col-span-2',
                isSelected
                  ? meta.borderActiveClass
                  : 'border-border-default bg-bg-surface hover:border-border-strong'
              )}
            >
              {/* Top Row: Icon + Name + Compact Badge + Quick-Sheet Trigger */}
              <div className="flex items-center justify-between gap-1.5 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={cn(
                      'grid size-8 place-items-center rounded-xl shrink-0',
                      meta.iconBgClass
                    )}
                  >
                    <Icon className="size-4" strokeWidth={1.9} />
                  </span>
                  <span className="text-xs sm:text-sm font-black text-text-primary truncate">
                    {ar ? meta.labelAr : meta.labelEn}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {topBadge}
                  <button
                    type="button"
                    aria-label={ar ? `إدارة سريعة: ${meta.labelAr}` : `Quick controls: ${meta.labelEn}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenSpaceQuickSheet(spaceId);
                    }}
                    className="grid size-8 place-items-center rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-subtle cursor-pointer transition-colors"
                  >
                    <SlidersHorizontal className="size-3.5" />
                  </button>
                </div>
              </div>

              {/* Strictly 1 Live Status Line */}
              <p className="text-[11.5px] font-medium text-text-secondary truncate m-0">
                {statusLine}
              </p>

              {/* Strictly 1 Quick Action */}
              {actionNode}
            </div>
          );
        })}
      </div>
    </section>
  );
});
TodaySpaceBento.displayName = 'TodaySpaceBento';
