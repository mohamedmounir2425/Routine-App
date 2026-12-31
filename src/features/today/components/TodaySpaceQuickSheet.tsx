import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowUpLeft,
  BookOpen,
  CalendarArrowUp,
  Check,
  Clock3,
  HeartPulse,
  Play,
  Plus,
  Undo2,
  Utensils,
} from 'lucide-react';
import type { LifeSpaceId } from '../../../types';
import type { TodayItem, TodaySpaceSnapshots } from '../todayTypes';
import { TODAY_SPACE_META } from '../todaySpaceMeta';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { cn } from '../../../lib/utils';

export interface TodaySpaceQuickSheetProps {
  ar: boolean;
  activeSpace: LifeSpaceId | null;
  onClose: () => void;
  items: TodayItem[];
  snapshots?: TodaySpaceSnapshots;
  busy: boolean;
  onTogglePrayer: (item: TodayItem) => void;
  onCompleteAzkar: (categoryKey: 'morning' | 'evening', isCompleted: boolean) => void;
  onAddQuranPage: (amount: number) => void;
  onLogLearning: (learningItemId: string, units: number, title: string) => void;
  onToggleMilestone: (milestoneId: string, planTitle: string, milestoneTitle: string) => void;
  onIncrementGoalTarget: (
    targetId: string,
    delta: number,
    planTitle: string,
    targetTitle: string
  ) => void;
  onSnoozePlan: (planId: string, planTitle: string) => void;
  onDepositVault: (vaultId: string, amount: number, title: string, currency: string) => void;
  onPayCommitment: (commitmentId: string, cycleKey: string, title: string) => void;
  onExecuteItem: (item: TodayItem) => void;
  onStartFocus: (taskId: string) => void;
  onDeferTask: (taskId: string) => void;
  onOpenNutrition: () => void;
  onOpenDeskBreak: () => void;
}

const PRAYER_SHORT: Record<string, { ar: string; en: string }> = {
  fajr: { ar: 'الفجر', en: 'Fajr' },
  dhuhr: { ar: 'الظهر', en: 'Dhuhr' },
  asr: { ar: 'العصر', en: 'Asr' },
  maghrib: { ar: 'المغرب', en: 'Maghrib' },
  isha: { ar: 'العشاء', en: 'Isha' },
};

const PRAYER_ORDER: Record<string, number> = {
  fajr: 0,
  dhuhr: 1,
  asr: 2,
  maghrib: 3,
  isha: 4,
};

export const TodaySpaceQuickSheet: React.FC<TodaySpaceQuickSheetProps> = ({
  ar,
  activeSpace,
  onClose,
  items,
  snapshots,
  busy,
  onTogglePrayer,
  onCompleteAzkar,
  onAddQuranPage,
  onLogLearning,
  onToggleMilestone,
  onIncrementGoalTarget,
  onSnoozePlan,
  onDepositVault,
  onPayCommitment,
  onExecuteItem,
  onStartFocus,
  onDeferTask,
  onOpenNutrition,
  onOpenDeskBreak,
}) => {
  const navigate = useNavigate();
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>({});

  if (!activeSpace) return null;

  const meta = TODAY_SPACE_META[activeSpace];

  const handleOpenSpace = () => {
    onClose();
    navigate(meta.route);
  };

  return (
    <ResponsiveOverlay
      open={Boolean(activeSpace)}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      kind="details"
      desktopVariant="side"
      title={ar ? `إدارة سريعة · ${meta.labelAr}` : `Quick controls · ${meta.labelEn}`}
      description={ar ? 'سجّل إنجازك مباشرة بدون مغادرة اليوم' : 'Log progress right from Today'}
      dir={ar ? 'rtl' : 'ltr'}
    >
      <div className="space-y-4 font-['Tajawal']">
        {/* WORSHIP */}
        {activeSpace === 'worship' && (() => {
          const w = snapshots?.worship;
          const prayers = items
            .filter((i) => i.type === 'prayer')
            .sort((a, b) => (PRAYER_ORDER[a.sourceId] ?? 9) - (PRAYER_ORDER[b.sourceId] ?? 9));
          const quranPct = w
            ? Math.min(100, Math.round((w.quranPagesToday / Math.max(1, w.quranDailyTarget)) * 100))
            : 0;
          const morningDone = Boolean(w?.morningAzkarDone);
          const eveningDone = Boolean(w?.eveningAzkarDone);
          const course = w?.activeCourse;
          const courseUnits =
            course?.unitLabel === 'page' ? Math.max(1, course.targetDailyUnits || 10) : 1;

          return (
            <>
              {prayers.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-black text-text-secondary m-0">
                    {ar ? 'الصلوات الخمس' : 'Five prayers'}
                  </h4>
                  <div className="grid grid-cols-5 gap-1.5">
                    {prayers.map((p) => {
                      const lbl = PRAYER_SHORT[p.sourceId] ?? { ar: p.title, en: p.title };
                      return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={busy}
                          onClick={() => onTogglePrayer(p)}
                          className={cn(
                            'min-h-12 px-1 rounded-xl border text-[11px] font-black flex flex-col items-center justify-center gap-0.5 cursor-pointer disabled:opacity-60',
                            p.isCompleted
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                              : 'bg-bg-subtle border-border-default text-text-secondary hover:border-border-strong'
                          )}
                        >
                          {p.isCompleted && <Check className="size-3 stroke-[2.75]" />}
                          <span>{ar ? lbl.ar : lbl.en}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Azkar */}
              <div className="space-y-2">
                <h4 className="text-xs font-black text-text-secondary m-0">
                  {ar ? 'الأذكار اليومية' : 'Daily Adhkar'}
                </h4>
                {(
                  [
                    { key: 'morning', labelAr: 'أذكار الصباح', labelEn: 'Morning Adhkar', done: morningDone },
                    { key: 'evening', labelAr: 'أذكار المساء', labelEn: 'Evening Adhkar', done: eveningDone },
                  ] as const
                ).map((entry) => (
                  <div
                    key={entry.key}
                    className="rounded-xl border border-border-default bg-bg-subtle/50 px-3 py-2.5 flex items-center justify-between gap-2"
                  >
                    <span className="text-xs sm:text-sm font-bold text-text-primary">
                      {ar ? entry.labelAr : entry.labelEn}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onCompleteAzkar(entry.key, entry.done)}
                        className={cn(
                          'min-h-10 px-3 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60',
                          entry.done
                            ? 'bg-bg-surface border-border-default text-text-muted'
                            : 'bg-emerald-500/14 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                        )}
                      >
                        {entry.done ? (
                          <>
                            <Undo2 className="size-3" />
                            <span>{ar ? 'تراجع' : 'Undo'}</span>
                          </>
                        ) : (
                          <>
                            <Check className="size-3.5" />
                            <span>{ar ? 'أتممتها' : 'Done'}</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        aria-label={ar ? `فتح ${entry.labelAr}` : `Open ${entry.labelEn}`}
                        onClick={() => {
                          onClose();
                          navigate(`/worship/azkar?session=${entry.key}`);
                        }}
                        className="min-w-10 min-h-10 grid place-items-center rounded-xl border border-border-default bg-bg-surface text-text-muted hover:text-text-primary cursor-pointer"
                      >
                        <BookOpen className="size-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Quran */}
              {w && (
                <div className="rounded-2xl border border-border-default bg-bg-subtle/50 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <span className="text-text-primary">{ar ? 'ورد القرآن اليومي' : 'Daily Quran'}</span>
                    <span dir="ltr" className="font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                      {w.quranPagesToday}/{w.quranDailyTarget} {ar ? 'صفحة' : 'p'}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-bg-surface overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${quranPct}%` }}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onAddQuranPage(1)}
                      className="flex-1 min-h-11 rounded-xl bg-emerald-500/14 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                    >
                      <Plus className="size-3.5" />
                      <span>{ar ? '+١ صفحة' : '+1 page'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onAddQuranPage(2)}
                      className="flex-1 min-h-11 rounded-xl bg-bg-surface border border-border-default text-text-primary text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                    >
                      <Plus className="size-3.5" />
                      <span>{ar ? '+٢ صفحات' : '+2 pages'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Active Course */}
              {course && (
                <div className="rounded-2xl border border-border-default bg-bg-subtle/50 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-black text-text-primary truncate">
                      {course.title}
                    </span>
                    <span dir="ltr" className="text-[11px] font-mono tabular-nums text-text-muted shrink-0">
                      {course.completedUnits}/{course.totalUnits}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={busy || course.completedUnits >= course.totalUnits}
                    onClick={() => onLogLearning(course.id, courseUnits, course.title)}
                    className="w-full min-h-11 rounded-xl bg-space-soft border border-space-border text-space-text text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Plus className="size-3.5" />
                    <span>
                      {course.completedUnits >= course.totalUnits
                        ? ar
                          ? 'مكتمل بفضل الله'
                          : 'Completed'
                        : ar
                          ? `تسجيل +${courseUnits} ${course.unitLabel === 'page' ? 'صفحة' : 'درس'}`
                          : `Log +${courseUnits}`}
                    </span>
                  </button>
                </div>
              )}
            </>
          );
        })()}

        {/* PLANS */}
        {activeSpace === 'plans' && (() => {
          const cards = snapshots?.plans?.activeCards ?? [];
          if (cards.length === 0) {
            return (
              <p className="text-xs text-text-muted text-center py-6 m-0">
                {ar ? 'لا توجد خطط نشطة حالياً.' : 'No active plans yet.'}
              </p>
            );
          }

          return (
            <div className="space-y-3">
              {cards.map((card) => (
                <div
                  key={card.id}
                  className="rounded-2xl border border-border-default bg-bg-subtle/40 p-3.5 space-y-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          navigate(`/plans/roadmap/${card.id}`);
                        }}
                        className="text-xs sm:text-sm font-black text-text-primary hover:text-space-text truncate text-start cursor-pointer"
                      >
                        {card.title}
                      </button>
                      <span dir="ltr" className="text-[11px] font-mono tabular-nums font-bold text-text-muted shrink-0">
                        {card.progressPercent}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-bg-surface overflow-hidden">
                      <div
                        className="h-full rounded-full bg-indigo-500 transition-all duration-300"
                        style={{ width: `${Math.min(100, card.progressPercent)}%` }}
                      />
                    </div>
                  </div>

                  {/* Next Milestone */}
                  {card.nextMilestone && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        onToggleMilestone(
                          card.nextMilestone!.id,
                          card.title,
                          card.nextMilestone!.title
                        )
                      }
                      className="w-full min-h-11 px-3 rounded-xl border border-border-default bg-bg-surface hover:border-space-border text-start flex items-center gap-2.5 cursor-pointer disabled:opacity-60"
                    >
                      <span className="size-5 rounded-md border border-border-strong grid place-items-center shrink-0" />
                      <span className="text-xs font-bold text-text-primary truncate flex-1">
                        {card.nextMilestone.title}
                      </span>
                      <span className="text-[10.5px] font-bold text-space-text shrink-0">
                        {ar ? 'محطة' : 'Step'}
                      </span>
                    </button>
                  )}

                  {/* Manual GoalTarget */}
                  {card.manualTarget && (() => {
                    const t = card.manualTarget;
                    const stepSmall = t.kind === 'currency' ? 100 : 1;
                    const stepBig = t.kind === 'currency' ? 500 : 5;
                    const unitLabel = t.kind === 'currency' ? t.currency || 'ج.م' : t.unit || '';
                    return (
                      <div className="rounded-xl border border-border-subtle bg-bg-surface px-3 py-2 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-text-secondary truncate">{t.title}</span>
                          <span dir="ltr" className="font-mono tabular-nums font-bold text-text-primary shrink-0">
                            {Math.round(t.currentValue).toLocaleString('en-US')}/
                            {Math.round(t.targetValue).toLocaleString('en-US')} {unitLabel}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              onIncrementGoalTarget(t.id, stepSmall, card.title, t.title)
                            }
                            className="flex-1 min-h-10 rounded-xl bg-indigo-500/12 border border-indigo-500/25 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold font-mono tabular-nums cursor-pointer disabled:opacity-60"
                          >
                            +{stepSmall}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              onIncrementGoalTarget(t.id, stepBig, card.title, t.title)
                            }
                            className="flex-1 min-h-10 rounded-xl bg-bg-subtle border border-border-default text-text-primary text-[11px] font-bold font-mono tabular-nums cursor-pointer disabled:opacity-60"
                          >
                            +{stepBig}
                          </button>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Linked Course */}
                  {card.linkedCourse && card.linkedCourse.completedUnits < card.linkedCourse.totalUnits && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        onLogLearning(
                          card.linkedCourse!.id,
                          card.linkedCourse!.unitLabel === 'page'
                            ? Math.max(1, card.linkedCourse!.targetDailyUnits || 10)
                            : 1,
                          card.linkedCourse!.title
                        )
                      }
                      className="w-full min-h-10 px-3 rounded-xl bg-space-soft border border-space-border text-space-text text-[11.5px] font-bold flex items-center justify-between gap-2 cursor-pointer disabled:opacity-60"
                    >
                      <span className="truncate">{card.linkedCourse.title}</span>
                      <span dir="ltr" className="font-mono tabular-nums shrink-0">
                        +1 ({card.linkedCourse.completedUnits}/{card.linkedCourse.totalUnits})
                      </span>
                    </button>
                  )}

                  {card.isIdle && (
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-border-subtle">
                      <span className="text-[11px] font-bold text-warning-text">
                        {ar ? `متوقفة منذ ${card.idleDays} أيام` : `Idle ${card.idleDays}d`}
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onSnoozePlan(card.id, card.title)}
                        className="min-h-9 px-2.5 rounded-lg border border-border-default bg-bg-surface text-[11px] font-bold text-text-secondary hover:text-text-primary cursor-pointer inline-flex items-center gap-1"
                      >
                        <Clock3 className="size-3" />
                        <span>{ar ? 'تأجيل يومين' : 'Snooze 2d'}</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          );
        })()}

        {/* FINANCE */}
        {activeSpace === 'finance' && (() => {
          const vaults = snapshots?.finance?.activeVaults ?? [];
          const dues = snapshots?.finance?.dueCommitments ?? [];

          return (
            <div className="space-y-4">
              {vaults.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-xs font-black text-text-secondary m-0">
                    {ar ? 'الحصالات النشطة' : 'Active vaults'}
                  </h4>
                  {vaults.map((v) => {
                    const pct = Math.min(
                      100,
                      Math.round((v.currentAmount / Math.max(1, v.targetAmount)) * 100)
                    );
                    const rawCustom = customAmounts[v.id] ?? '';
                    const parsedCustom = Number(rawCustom);
                    return (
                      <div
                        key={v.id}
                        className="rounded-2xl border border-border-default bg-bg-subtle/40 p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-black text-text-primary truncate">{v.title}</span>
                          <span dir="ltr" className="font-mono tabular-nums font-bold text-text-muted shrink-0">
                            {pct}%
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-bg-surface overflow-hidden">
                          <div
                            className="h-full rounded-full bg-teal-500 transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <p dir="ltr" className="text-[11px] font-mono tabular-nums text-text-secondary m-0 text-start">
                          {Math.round(v.currentAmount).toLocaleString('en-US')} /{' '}
                          {Math.round(v.targetAmount).toLocaleString('en-US')} {v.currency}
                        </p>
                        <div className="grid grid-cols-3 gap-1.5">
                          {[100, 250, 500].map((amt) => (
                            <button
                              key={amt}
                              type="button"
                              disabled={busy}
                              onClick={() => onDepositVault(v.id, amt, v.title, v.currency)}
                              className="min-h-10 rounded-xl bg-teal-500/12 border border-teal-500/25 text-teal-700 dark:text-teal-300 text-[11px] font-bold font-mono tabular-nums cursor-pointer disabled:opacity-60"
                            >
                              +{amt}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={1}
                            inputMode="numeric"
                            value={rawCustom}
                            onChange={(e) =>
                              setCustomAmounts((prev) => ({ ...prev, [v.id]: e.target.value }))
                            }
                            placeholder={ar ? 'مبلغ آخر...' : 'Custom amount…'}
                            className="flex-1 min-w-0 min-h-10 px-3 rounded-xl bg-bg-surface border border-border-default text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-space-primary"
                          />
                          <button
                            type="button"
                            disabled={busy || !Number.isFinite(parsedCustom) || parsedCustom <= 0}
                            onClick={() => {
                              onDepositVault(v.id, parsedCustom, v.title, v.currency);
                              setCustomAmounts((prev) => ({ ...prev, [v.id]: '' }));
                            }}
                            className="min-h-10 px-3 rounded-xl bg-space-primary text-space-primary-fg text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            {ar ? 'إيداع' : 'Add'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {dues.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-black text-text-secondary m-0">
                    {ar ? 'الالتزامات القريبة' : 'Due commitments'}
                  </h4>
                  {dues.map((d) => (
                    <div
                      key={`${d.id}_${d.cycleKey}`}
                      className="rounded-xl border border-border-default bg-bg-subtle/50 px-3 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-text-primary m-0 truncate">
                          {d.title}
                        </p>
                        <p dir="ltr" className="text-[11px] font-mono tabular-nums text-text-muted m-0 text-start">
                          {Math.round(d.amount).toLocaleString('en-US')} {d.currency}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onPayCommitment(d.id, d.cycleKey, d.title)}
                        className={cn(
                          'min-h-10 px-3 rounded-xl border text-[11px] font-bold cursor-pointer disabled:opacity-60',
                          d.isPaid
                            ? 'bg-emerald-500/14 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                            : 'bg-bg-surface border-border-default text-text-primary hover:border-space-border'
                        )}
                      >
                        {d.isPaid ? (ar ? 'مدفوع' : 'Paid') : ar ? 'سداد' : 'Pay'}
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {vaults.length === 0 && dues.length === 0 && (
                <p className="text-xs text-text-muted text-center py-6 m-0">
                  {ar ? 'لا توجد حصالات أو التزامات مستحقة حالياً.' : 'No vaults or due commitments.'}
                </p>
              )}
            </div>
          );
        })()}

        {/* HEALTH */}
        {activeSpace === 'health' && (() => {
          const workouts = items.filter((i) => i.type === 'workout' && i.status !== 'skipped');
          return (
            <div className="space-y-3">
              {workouts.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-black text-text-secondary m-0">
                    {ar ? 'تمارين اليوم' : 'Today workouts'}
                  </h4>
                  {workouts.map((w) => (
                    <div
                      key={w.id}
                      className="rounded-xl border border-border-default bg-bg-subtle/50 px-3 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-text-primary m-0 truncate">
                          {w.title}
                        </p>
                        {w.subtitle && (
                          <p className="text-[11px] text-text-muted m-0 truncate">{w.subtitle}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={busy || w.isCompleted || w.actionPayload?.canStart === false}
                        onClick={() => {
                          onClose();
                          onExecuteItem(w);
                        }}
                        className="min-h-10 px-3 rounded-xl bg-cyan-500/14 border border-cyan-500/35 text-cyan-700 dark:text-cyan-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                      >
                        {w.isCompleted ? <Check className="size-3.5" /> : <Play className="size-3 fill-current" />}
                        <span>{w.isCompleted ? (ar ? 'أُنجز' : 'Done') : ar ? 'ابدأ' : 'Start'}</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenNutrition();
                }}
                className="w-full min-h-12 px-4 rounded-2xl border border-border-default bg-bg-subtle/50 hover:border-cyan-500/40 flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="flex items-center gap-2 text-xs sm:text-sm font-bold text-text-primary">
                  <Utensils className="size-4 text-cyan-600 dark:text-cyan-400" />
                  <span>{ar ? 'تسجيل التغذية اليومية' : 'Log daily nutrition'}</span>
                </span>
                <ArrowUpLeft className="size-4 text-text-muted" />
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDeskBreak();
                }}
                className="w-full min-h-12 px-4 rounded-2xl border border-border-default bg-bg-subtle/50 hover:border-cyan-500/40 flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="flex items-center gap-2 text-xs sm:text-sm font-bold text-text-primary">
                  <HeartPulse className="size-4 text-cyan-600 dark:text-cyan-400" />
                  <span>{ar ? 'فاصل إطالة الظهر (٦٠ ث)' : 'Back stretch break (60s)'}</span>
                </span>
                <ArrowUpLeft className="size-4 text-text-muted" />
              </button>
            </div>
          );
        })()}

        {/* WORK / HOME */}
        {(activeSpace === 'work' || activeSpace === 'home') && (() => {
          const spacePending = items.filter(
            (i) => i.space === activeSpace && !i.isCompleted && i.status !== 'skipped'
          );
          if (spacePending.length === 0) {
            return (
              <p className="text-xs text-text-muted text-center py-6 m-0">
                {ar ? 'لا توجد مهام متبقية اليوم في هذه المساحة.' : 'No pending items in this space today.'}
              </p>
            );
          }

          return (
            <div className="space-y-2">
              {spacePending.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-border-default bg-bg-subtle/50 px-3 py-2.5 flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onExecuteItem(item)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-start cursor-pointer"
                  >
                    <span className="size-5 rounded-md border border-border-strong shrink-0" />
                    <span className="text-xs sm:text-sm font-bold text-text-primary truncate">
                      {item.title}
                    </span>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    {activeSpace === 'work' && item.actionType === 'toggle_task' && (
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={ar ? `تركيز على ${item.title}` : `Focus on ${item.title}`}
                        onClick={() => onStartFocus(item.sourceId)}
                        className="min-w-10 min-h-10 grid place-items-center rounded-xl bg-blue-500/12 border border-blue-500/25 text-blue-700 dark:text-blue-300 cursor-pointer"
                      >
                        <Play className="size-3.5 fill-current" />
                      </button>
                    )}
                    {item.actionType === 'toggle_task' && (
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={ar ? `ترحيل ${item.title} لبكرة` : `Defer ${item.title}`}
                        onClick={() => onDeferTask(item.sourceId)}
                        className="min-w-10 min-h-10 grid place-items-center rounded-xl border border-border-default bg-bg-surface text-text-muted hover:text-text-primary cursor-pointer"
                      >
                        <CalendarArrowUp className="size-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          );
        })()}

        {/* Footer link to full space */}
        <div className="pt-2 border-t border-border-subtle">
          <button
            type="button"
            onClick={handleOpenSpace}
            className="w-full min-h-11 px-4 rounded-xl border border-border-default bg-bg-subtle hover:border-space-border text-xs font-black text-text-primary inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span>{ar ? `فتح مساحة ${meta.labelAr}` : `Open ${meta.labelEn}`}</span>
            <ArrowUpLeft className="size-4" />
          </button>
        </div>
      </div>
    </ResponsiveOverlay>
  );
};
