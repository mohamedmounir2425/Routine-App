import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  PiggyBank,
  Plus,
  RefreshCw,
  RotateCcw,
  ShoppingBasket,
  Sparkles,
  Wallet,
  Zap,
} from 'lucide-react';
import type { PlannedHomeShoppingSummary } from '../../../db/financeBridge';
import { toast } from 'sonner';
import { ConfirmOverlay } from '../../../components/ui/ResponsiveOverlay';
import { cn } from '../../../lib/utils';
import { type CycleSnapshot } from '../financeEngine';
import {
  COMMITMENT_KIND_META,
  DEFAULT_QUICK_PRESETS,
  type FinanceProfile,
  type FinanceTransaction,
  type QuickSpendPreset,
} from '../financeModel';
import { deleteFinanceTransaction, toggleCommitmentPaid } from '../financeRepository';
import {
  CategoryIcon,
  CommitmentKindIcon,
  FinanceIconTile,
  MoneyValue,
  SectionHeader,
  StatusPill,
  TransactionRow,
} from '../components/FinanceUI';

export interface FinanceOverviewViewProps {
  profile: FinanceProfile;
  snapshot: CycleSnapshot;
  plannedShopping?: PlannedHomeShoppingSummary | null;
  onOpenQuickExpense: (preset?: QuickSpendPreset) => void;
  onEditTransaction: (tx: FinanceTransaction) => void;
  onOpenReconcile: () => void;
  onOpenPaydaySplit: () => void;
  onReturnCurrentCycle: () => void;
  onResetDemo: () => void;
  onClearDemo: () => void;
}

const PACING_META = {
  healthy: {
    label: 'وتيرة متوازنة',
    tone: 'success' as const,
    barClass: 'bg-space-primary',
  },
  watch: {
    label: 'أسرع قليلاً من الوقت',
    tone: 'warning' as const,
    barClass: 'bg-warning-base',
  },
  fast: {
    label: 'وتيرة صرف مرتفعة',
    tone: 'warning' as const,
    barClass: 'bg-warning-base',
  },
  overspent: {
    label: 'تجاوزت المتاح الآمن',
    tone: 'danger' as const,
    barClass: 'bg-danger-base',
  },
} as const;

export function FinanceOverviewView({
  profile,
  snapshot,
  plannedShopping,
  onOpenQuickExpense,
  onEditTransaction,
  onOpenReconcile,
  onOpenPaydaySplit,
  onReturnCurrentCycle,
  onResetDemo,
  onClearDemo,
}: FinanceOverviewViewProps) {
  const navigate = useNavigate();
  const [deletingTx, setDeletingTx] = useState<FinanceTransaction | null>(null);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  const hide = profile.hideBalances;
  const currency = profile.currency;
  const pacing = PACING_META[snapshot.pacingStatus];
  const recentTx = snapshot.cycleTransactions.slice(0, 5);
  const quickPresets = profile.quickPresets?.length ? profile.quickPresets : DEFAULT_QUICK_PRESETS;
  const isEmptySetup =
    profile.monthlyIncome <= 0 &&
    snapshot.activeCommitments.length === 0 &&
    snapshot.cycleTransactions.length === 0;

  const handleCheckCommitment = async (id: string, title: string) => {
    const paidNow = await toggleCommitmentPaid(id, snapshot.cycle.cycleKey);
    if (paidNow) {
      toast.success(`تم تسجيل سداد "${title}"`);
    }
  };

  return (
    <div className="space-y-5">
      {/* Past Cycle Archive Banner */}
      {snapshot.cycle.isPastCycle && (
        <div className="rounded-xl border border-border-default bg-bg-subtle/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="text-xs text-text-secondary font-medium tabular-nums">
            ملخص أرشيف دورة {snapshot.cycle.cycleKey} ({snapshot.cycle.startDate} — {snapshot.cycle.endDate})
          </div>
          <button
            type="button"
            onClick={onReturnCurrentCycle}
            className="min-h-8 rounded-lg border border-border-default bg-bg-surface px-2.5 text-[11px] font-semibold text-text-primary hover:bg-bg-subtle transition-colors cursor-pointer"
          >
            العودة للدورة الحالية
          </button>
        </div>
      )}

      {/* Planned Home Shopping Budget Card */}
      {snapshot.cycle.isCurrentCycle &&
        plannedShopping &&
        (plannedShopping.neededTotal > 0 || plannedShopping.neededUnpricedCount > 0) && (() => {
          const covers = snapshot.safeToSpend >= plannedShopping.neededTotal;
          const diff = Math.abs(snapshot.safeToSpend - plannedShopping.neededTotal);
          return (
            <div className="rounded-2xl border border-border-default bg-bg-surface p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <FinanceIconTile size="sm" tone={covers ? 'accent' : 'danger'}>
                  <ShoppingBasket className="size-4" />
                </FinanceIconTile>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-text-primary">
                    <span>مشتريات البيت المطلوبة</span>
                    {plannedShopping.neededTotal > 0 && (
                      <span className="tabular-nums text-space-primary">
                        <MoneyValue
                          amount={plannedShopping.neededTotal}
                          currency={currency}
                          hidden={hide}
                        />
                      </span>
                    )}
                    {plannedShopping.neededUnpricedCount > 0 && (
                      <span className="rounded-full bg-bg-subtle px-2 py-0.5 text-[10.5px] font-medium text-text-muted">
                        +{plannedShopping.neededUnpricedCount} بدون سعر
                      </span>
                    )}
                  </div>
                  {plannedShopping.neededTotal > 0 && (
                    <div className="mt-1 flex items-center gap-1.5 text-[11.5px] font-semibold">
                      {covers ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 tabular-nums">
                          <CheckCircle2 className="size-3.5 shrink-0" />
                          <span>
                            المتاح الآمن يكفي — سيتبقى{' '}
                            <MoneyValue amount={diff} currency={currency} hidden={hide} />
                          </span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-danger-base tabular-nums">
                          <AlertTriangle className="size-3.5 shrink-0" />
                          <span>
                            يوجد عجز{' '}
                            <MoneyValue amount={diff} currency={currency} hidden={hide} /> عن المتاح
                            الآمن
                          </span>
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/home/shopping')}
                className="min-h-8 shrink-0 rounded-xl border border-border-default bg-bg-subtle/70 px-3 text-xs font-bold text-text-primary hover:bg-bg-subtle transition-colors cursor-pointer"
              >
                فتح المشتريات
              </button>
            </div>
          );
        })()}

      {/* Quiet Demo Banner */}
      {profile.isDemoMode && (
        <div className="rounded-xl border border-border-default bg-bg-subtle/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs text-text-secondary min-w-0">
            <Sparkles className="size-3.5 text-text-muted shrink-0" />
            <span className="truncate font-medium">بيانات تجريبية للمعاينة</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onResetDemo}
              className="min-h-8 inline-flex items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold text-text-secondary hover:bg-bg-surface hover:text-text-primary transition-colors cursor-pointer"
            >
              <RotateCcw className="size-3" />
              <span>إعادة ضبط</span>
            </button>
            <button
              type="button"
              onClick={() => setClearConfirmOpen(true)}
              className="min-h-8 inline-flex items-center rounded-lg border border-border-default bg-bg-surface px-2.5 text-[11px] font-semibold text-text-primary hover:bg-bg-subtle transition-colors cursor-pointer"
            >
              ابدأ ببياناتي
            </button>
          </div>
        </div>
      )}

      {/* Calm Empty State */}
      {isEmptySetup && (
        <div className="rounded-2xl border border-dashed border-border-strong bg-bg-surface p-8 text-center space-y-3">
          <FinanceIconTile size="lg" className="mx-auto">
            <Wallet className="size-5" />
          </FinanceIconTile>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-text-primary">ابدأ تقسيمة شهرك</h2>
            <p className="text-xs text-text-muted max-w-md mx-auto leading-relaxed">
              حدّد دخلك ويوم القبض والتزاماتك الثابتة، وسيُحسب لك المتاح الآمن للصرف يومياً وأسبوعياً.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={onOpenPaydaySplit}
              className="min-h-10 rounded-xl bg-space-primary px-4 text-xs font-bold text-space-primary-fg hover:bg-space-primary-hover transition-colors cursor-pointer"
            >
              إعداد تقسيمة القبض
            </button>
            <button
              type="button"
              onClick={onResetDemo}
              className="min-h-10 rounded-xl border border-border-default bg-bg-surface px-4 text-xs font-semibold text-text-secondary hover:bg-bg-subtle transition-colors cursor-pointer"
            >
              تحميل بيانات تجريبية
            </button>
          </div>
        </div>
      )}

      {/* HERO CARD: Compact 2-column on desktop (lg:), Mercury / Copilot-style */}
      <section className="rounded-2xl border border-border-default bg-bg-surface p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 lg:items-center">
          {/* Start Column: Primary Safe-to-Spend + Pacing Radar */}
          <div className="lg:col-span-7 space-y-3.5">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-text-secondary">
                  <span className="size-2 rounded-full bg-space-primary" aria-hidden="true" />
                  <span>المتاح للصرف بأمان</span>
                </span>
                <span className="text-xs text-text-muted tabular-nums">
                  باقي {snapshot.cycle.daysRemaining} يوم
                </span>
              </div>

              <div className="space-y-1">
                <MoneyValue
                  amount={snapshot.safeToSpend}
                  currency={currency}
                  hidden={hide}
                  size="hero"
                  tone={snapshot.safeToSpend < 0 ? 'negative' : 'default'}
                />
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
                  <span className="inline-flex items-baseline gap-1">
                    <span>يومياً</span>
                    <MoneyValue amount={snapshot.dailyAllowance} currency={currency} hidden={hide} size="xs" tone="accent" />
                  </span>
                  <span aria-hidden="true" className="text-border-strong">·</span>
                  <span className="inline-flex items-baseline gap-1">
                    <span>أسبوعياً</span>
                    <MoneyValue amount={snapshot.weeklyAllowance} currency={currency} hidden={hide} size="xs" tone="muted" />
                  </span>
                </div>
              </div>
            </div>

            {/* Integrated Pacing Radar */}
            <div className="border-t border-border-subtle pt-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-text-secondary">سرعة الصرف</span>
                <StatusPill tone={pacing.tone} dot>
                  {pacing.label}
                </StatusPill>
              </div>

              <div className="relative h-2 rounded-full bg-bg-subtle">
                <div
                  className={cn('h-full rounded-full transition-all duration-500', pacing.barClass)}
                  style={{ width: `${Math.min(100, snapshot.spentPctOfBudget)}%` }}
                />
                <div
                  aria-hidden="true"
                  title="موقعك في الشهر"
                  className="absolute -top-[3px] h-3.5 w-0.5 rounded-full bg-text-primary/70"
                  style={{ insetInlineStart: `${snapshot.cycle.timeProgressPct}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-text-muted tabular-nums">
                <span className="inline-flex items-baseline gap-1">
                  <span>صرفت</span>
                  <MoneyValue amount={snapshot.variableSpent} currency={currency} hidden={hide} size="xs" tone="muted" />
                  <span>({snapshot.spentPctOfBudget}%)</span>
                </span>
                <span>مرّ {snapshot.cycle.timeProgressPct}% من الشهر</span>
              </div>
            </div>
          </div>

          {/* End Column: Ledger Summary + Savings Footnote + Desktop-only Payday Action */}
          <div className="lg:col-span-5 space-y-3 lg:border-s lg:border-border-subtle lg:ps-6">
            <div className="grid grid-cols-3 [&>*:not(:first-child)]:border-s [&>*:not(:first-child)]:border-border-subtle rounded-xl border border-border-subtle bg-bg-subtle/50 py-3 px-2">
              <div className="px-2 text-center space-y-0.5">
                <div className="text-[11px] font-medium text-text-muted">الدخل</div>
                <MoneyValue amount={snapshot.totalIncome} currency={currency} hidden={hide} size="sm" />
              </div>
              <div className="px-2 text-center space-y-0.5">
                <div className="text-[11px] font-medium text-text-muted">الالتزامات</div>
                <MoneyValue amount={snapshot.totalCommitments} currency={currency} hidden={hide} size="sm" />
              </div>
              <div className="px-2 text-center space-y-0.5">
                <div className="text-[11px] font-medium text-text-muted">الادخار</div>
                <MoneyValue amount={snapshot.reservedSavingsTotal} currency={currency} hidden={hide} size="sm" />
              </div>
            </div>

            {snapshot.gameyaSavingsMonthly > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 px-1 text-[11.5px] text-text-secondary">
                <PiggyBank className="size-3.5 text-space-text shrink-0" strokeWidth={1.85} />
                <span>إجمالي ادخارك الشهري الفعلي (بالجمعيات والحصالات):</span>
                <MoneyValue
                  amount={snapshot.trueMonthlySavings}
                  currency={currency}
                  hidden={hide}
                  size="xs"
                  tone="default"
                />
                <span className="text-text-muted tabular-nums">({snapshot.trueSavingsRatePct}% من دخلك)</span>
              </div>
            )}

            <button
              type="button"
              onClick={onOpenPaydaySplit}
              className="hidden md:inline-flex w-full min-h-9 items-center justify-center gap-1.5 rounded-xl border border-border-default bg-bg-surface px-4 text-xs font-semibold text-text-primary hover:bg-bg-subtle transition-colors cursor-pointer"
            >
              <Wallet className="size-3.5 text-text-secondary" />
              <span>تقسيمة القبض</span>
            </button>
          </div>
        </div>

        {/* Mobile Action Row (hidden on md+ to avoid duplicating desktop header actions) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-3 border-t border-border-subtle md:hidden">
          <button
            type="button"
            onClick={() => onOpenQuickExpense()}
            className="min-h-11 inline-flex items-center justify-center gap-1.5 rounded-xl bg-space-primary px-4 text-xs sm:text-[13px] font-bold text-space-primary-fg hover:bg-space-primary-hover transition-colors cursor-pointer"
          >
            <Plus className="size-4" strokeWidth={2.4} />
            <span>مصروف سريع</span>
          </button>
          <button
            type="button"
            onClick={onOpenReconcile}
            className="min-h-11 inline-flex items-center justify-center gap-1.5 rounded-xl border border-border-default bg-bg-surface px-4 text-xs sm:text-[13px] font-semibold text-text-primary hover:bg-bg-subtle transition-colors cursor-pointer"
          >
            <RefreshCw className="size-3.5 text-text-secondary" />
            <span>معايا كام دلوقتي؟</span>
          </button>
          <button
            type="button"
            onClick={onOpenPaydaySplit}
            className="min-h-11 inline-flex items-center justify-center gap-1.5 rounded-xl border border-border-default bg-bg-surface px-4 text-xs sm:text-[13px] font-semibold text-text-primary hover:bg-bg-subtle transition-colors cursor-pointer"
          >
            <Wallet className="size-3.5 text-text-secondary" />
            <span>تقسيمة القبض</span>
          </button>
        </div>
      </section>

      {/* 1-Tap Quick Spend Presets (Outside Hero Card) */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {quickPresets.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => onOpenQuickExpense(preset)}
            className="min-h-9 shrink-0 inline-flex items-center gap-1.5 rounded-full border border-border-default bg-bg-surface px-3.5 text-xs font-medium text-text-secondary hover:border-space-border hover:text-text-primary hover:bg-bg-subtle/60 transition-colors cursor-pointer"
          >
            <CategoryIcon
              categoryId={preset.categoryId}
              customCategories={profile.customCategories}
              className="size-3.5 text-text-muted"
            />
            <span>{preset.label}</span>
          </button>
        ))}
      </div>

      {/* Impulse Leak Nudge */}
      {snapshot.impulseTotal > 0 && (
        <button
          type="button"
          onClick={() => navigate('/finance/insights')}
          className="w-full rounded-2xl border border-warning-border/70 bg-bg-surface px-4 py-3 flex items-center justify-between gap-3 text-start hover:bg-bg-subtle/40 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <FinanceIconTile size="sm" tone="warning">
              <Zap className="size-4" strokeWidth={1.85} />
            </FinanceIconTile>
            <div className="min-w-0">
              <div className="text-xs font-bold text-text-primary flex flex-wrap items-baseline gap-1">
                <span>مشتريات اندفاعية هذا الشهر:</span>
                <MoneyValue amount={snapshot.impulseTotal} currency={currency} hidden={hide} size="xs" tone="default" />
              </div>
              <div className="text-[11px] text-text-muted mt-0.5 tabular-nums">
                {snapshot.impulseCount} عمليات غير مخطط لها — عرض التفاصيل
              </div>
            </div>
          </div>
          <ChevronLeft className="size-4 text-text-muted shrink-0" />
        </button>
      )}

      {/* 2-Column Ledger Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Unpaid Commitments */}
        <section className="rounded-2xl border border-border-default bg-bg-surface overflow-hidden">
          <div className="px-4 py-3.5 border-b border-border-subtle">
            <SectionHeader
              title="التزامات متبقية"
              subtitle="محجوزة مسبقاً — علّم عليها بعد السداد"
              action={
                <button
                  type="button"
                  onClick={() => navigate('/finance/commitments')}
                  className="min-h-8 inline-flex items-center gap-1 rounded-lg px-2 text-xs font-semibold text-text-secondary hover:bg-bg-subtle hover:text-text-primary transition-colors cursor-pointer"
                >
                  <span>الكل</span>
                  <ChevronLeft className="size-3.5" />
                </button>
              }
            />
          </div>

          {snapshot.unpaidCommitments.length === 0 ? (
            <div className="px-4 py-8 text-center space-y-1.5">
              <CheckCircle2 className="size-5 text-success-text mx-auto" strokeWidth={1.85} />
              <div className="text-xs font-semibold text-text-secondary">
                تم سداد جميع التزامات الدورة الحالية
              </div>
            </div>
          ) : (
            <div className="divide-y divide-border-subtle">
              {snapshot.unpaidCommitments.map((item) => {
                const meta = COMMITMENT_KIND_META[item.kind];
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-bg-subtle/40 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <FinanceIconTile size="md">
                        <CommitmentKindIcon kind={item.kind} className="size-4" />
                      </FinanceIconTile>
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-text-primary truncate">{item.title}</div>
                        <div className="text-[11px] text-text-muted tabular-nums mt-0.5">
                          {meta.labelAr} · يوم {item.dueDay}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <MoneyValue amount={item.amount} currency={currency} hidden={hide} size="sm" />
                      <button
                        type="button"
                        onClick={() => void handleCheckCommitment(item.id, item.title)}
                        className="min-h-8 px-2.5 rounded-lg border border-border-default bg-bg-surface text-[11px] font-semibold text-text-primary hover:border-space-border hover:bg-space-soft hover:text-space-text inline-flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Check className="size-3" />
                        <span>دفعت</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {snapshot.paidCommitments.length > 0 && (
            <div className="px-4 py-2.5 border-t border-border-subtle bg-bg-subtle/40 text-[11px] text-text-muted flex items-center justify-between">
              <span className="tabular-nums">تم سداد {snapshot.paidCommitments.length} التزامات</span>
              <MoneyValue amount={snapshot.paidCommitmentsTotal} currency={currency} hidden={hide} size="xs" tone="positive" />
            </div>
          )}
        </section>

        {/* Recent Transactions */}
        <section className="rounded-2xl border border-border-default bg-bg-surface overflow-hidden">
          <div className="px-4 py-3.5 border-b border-border-subtle">
            <SectionHeader
              title="آخر الحركات"
              subtitle="أحدث 5 عمليات في الدورة الحالية"
              action={
                <button
                  type="button"
                  onClick={() => navigate('/finance/insights')}
                  className="min-h-8 inline-flex items-center gap-1 rounded-lg px-2 text-xs font-semibold text-text-secondary hover:bg-bg-subtle hover:text-text-primary transition-colors cursor-pointer"
                >
                  <span>السجل الكامل</span>
                  <ChevronLeft className="size-3.5" />
                </button>
              }
            />
          </div>

          {recentTx.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-text-muted">
              لا توجد حركات مسجلة في الدورة الحالية بعد.
            </div>
          ) : (
            <div className="divide-y divide-border-subtle">
              {recentTx.map((tx) => (
                <TransactionRow
                  key={tx.id}
                  tx={tx}
                  currency={currency}
                  hideBalances={hide}
                  customCategories={profile.customCategories}
                  onEdit={onEditTransaction}
                  onDelete={setDeletingTx}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Delete Tx Confirm */}
      <ConfirmOverlay
        open={Boolean(deletingTx)}
        onCancel={() => setDeletingTx(null)}
        tone="danger"
        title="حذف الحركة؟"
        description={
          deletingTx
            ? `سيتم حذف "${deletingTx.title}" بقيمة ${Math.round(deletingTx.amount).toLocaleString('en-US')} ${currency} وإعادة حساب المتاح اليومي.`
            : undefined
        }
        confirmLabel="حذف"
        cancelLabel="إلغاء"
        onConfirm={async () => {
          if (!deletingTx) return;
          await deleteFinanceTransaction(deletingTx.id);
          toast.success('تم حذف الحركة');
          setDeletingTx(null);
        }}
      />

      {/* Clear Demo Confirm */}
      <ConfirmOverlay
        open={clearConfirmOpen}
        onCancel={() => setClearConfirmOpen(false)}
        tone="warning"
        title="البدء ببياناتك من الصفر؟"
        description="سيتم مسح البيانات التجريبية لتتمكن من إضافة دخلك والتزاماتك الحقيقية. يمكنك استعادة البيانات التجريبية لاحقاً عند الحاجة."
        confirmLabel="مسح والبدء"
        cancelLabel="إلغاء"
        onConfirm={async () => {
          onClearDemo();
          setClearConfirmOpen(false);
        }}
      />
    </div>
  );
}
