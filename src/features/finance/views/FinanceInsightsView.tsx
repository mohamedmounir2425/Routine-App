import { useMemo, useState } from 'react';
import { Pencil, Search, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { cn } from '../../../lib/utils';
import { computeCycleHistory, type CycleSnapshot } from '../financeEngine';
import {
  getAllFinanceCategories,
  getFinanceCategory,
  type FinanceCategoryId,
  type FinanceCommitment,
  type FinanceProfile,
  type FinanceTransaction,
  type FinanceVault,
} from '../financeModel';
import { deleteFinanceTransaction, setCategoryBudgetLimit } from '../financeRepository';
import {
  CategoryDonutChart,
  CycleComparisonChart,
  SalaryAllocationBar,
  SpendingBurnupChart,
} from '../components/FinanceCharts';
import {
  AmountInput,
  CategoryIcon,
  FinanceIconTile,
  MoneyValue,
  SectionHeader,
  TransactionRow,
} from '../components/FinanceUI';

export interface FinanceInsightsViewProps {
  profile: FinanceProfile;
  commitments: FinanceCommitment[];
  transactions: FinanceTransaction[];
  vaults: FinanceVault[];
  snapshot: CycleSnapshot;
  todayStr: string;
  onSelectCycle: (cycleKey: string) => void;
  onEditTransaction: (tx: FinanceTransaction) => void;
}

export function FinanceInsightsView({
  profile,
  commitments,
  transactions,
  vaults,
  snapshot,
  todayStr,
  onSelectCycle,
  onEditTransaction,
}: FinanceInsightsViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | FinanceCategoryId>('all');
  const [impulseOnly, setImpulseOnly] = useState(false);
  const [deletingTx, setDeletingTx] = useState<FinanceTransaction | null>(null);
  const [editingLimitCat, setEditingLimitCat] = useState<FinanceCategoryId | null>(null);
  const [limitText, setLimitText] = useState('');

  const hide = profile.hideBalances;
  const currency = profile.currency;
  const impulseSharePct =
    snapshot.variableSpent > 0 ? Math.round((snapshot.impulseTotal / snapshot.variableSpent) * 100) : 0;

  const allCategories = useMemo(
    () => getAllFinanceCategories(profile.customCategories),
    [profile.customCategories]
  );

  const cycleHistory = useMemo(
    () => computeCycleHistory(profile, commitments, transactions, vaults, todayStr, 6),
    [profile, commitments, transactions, vaults, todayStr]
  );

  const filteredTx = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.cycleTransactions.filter((tx) => {
      if (categoryFilter !== 'all' && tx.categoryId !== categoryFilter) return false;
      if (impulseOnly && !tx.isImpulse) return false;
      if (q) {
        const cat = getFinanceCategory(tx.categoryId, profile.customCategories);
        const hay = `${tx.title} ${tx.notes ?? ''} ${cat.labelAr}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [snapshot.cycleTransactions, search, categoryFilter, impulseOnly, profile.customCategories]);

  const openLimitEditor = (catId: FinanceCategoryId) => {
    setEditingLimitCat(catId);
    const current = profile.categoryLimits[catId] ?? 0;
    setLimitText(current > 0 ? String(current) : '');
  };

  return (
    <div className="space-y-5">
      {/* Unified 3-column Neutral KPI Card */}
      <section className="rounded-2xl border border-border-default bg-bg-surface grid grid-cols-1 sm:grid-cols-3 [&>*:not(:first-child)]:border-t sm:[&>*:not(:first-child)]:border-t-0 sm:[&>*:not(:first-child)]:border-s [&>*:not(:first-child)]:border-border-subtle overflow-hidden">
        <div className="p-4 flex flex-col items-start gap-1.5">
          <div className="text-[11px] font-medium text-text-muted">المصاريف المتغيرة</div>
          <MoneyValue amount={snapshot.variableSpent} currency={currency} hidden={hide} size="lg" />
          <div className="text-[11px] text-text-muted tabular-nums">
            من {snapshot.cycle.startDate}
          </div>
        </div>

        <div className="p-4 flex flex-col items-start gap-1.5">
          <div className="text-[11px] font-medium text-text-muted flex items-center gap-1">
            <Zap className="size-3" />
            <span>مصروفات اندفاعية</span>
          </div>
          <MoneyValue
            amount={snapshot.impulseTotal}
            currency={currency}
            hidden={hide}
            size="lg"
            className={snapshot.impulseTotal > 0 ? 'text-warning-text' : undefined}
          />
          <div className="text-[11px] text-text-muted tabular-nums">
            {impulseSharePct}% من الصرف · {snapshot.impulseCount} عمليات
          </div>
        </div>

        <div className="p-4 flex flex-col items-start gap-1.5">
          <div className="text-[11px] font-medium text-text-muted">المتبقي في المتاح الآمن</div>
          <MoneyValue
            amount={snapshot.safeToSpend}
            currency={currency}
            hidden={hide}
            size="lg"
            tone={snapshot.safeToSpend < 0 ? 'negative' : 'accent'}
          />
          <div className="text-[11px] text-text-muted inline-flex items-baseline gap-1.5">
            <span>يومياً</span>
            <MoneyValue amount={snapshot.dailyAllowance} currency={currency} hidden={hide} size="xs" tone="muted" />
          </div>
        </div>
      </section>

      {/* Salary Allocation Bar */}
      <SalaryAllocationBar snapshot={snapshot} currency={currency} hideBalances={hide} />

      {/* Burn-up & Cycle Comparison Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SpendingBurnupChart snapshot={snapshot} currency={currency} hideBalances={hide} />
        <CycleComparisonChart
          history={cycleHistory}
          activeCycleKey={snapshot.cycle.cycleKey}
          currency={currency}
          hideBalances={hide}
          onSelectCycle={onSelectCycle}
        />
      </div>

      {/* Category Breakdown */}
      <section className="rounded-2xl border border-border-default bg-bg-surface overflow-hidden">
        <div className="px-4 py-3.5 border-b border-border-subtle">
          <SectionHeader
            title="توزيع المصروفات"
            subtitle={`مقارنة بمرور ${snapshot.cycle.timeProgressPct}% من الدورة — اضغط على شريحة لتصفية السجل أو عدّل سقف أي بند`}
          />
        </div>

        <CategoryDonutChart
          breakdown={snapshot.categoryBreakdown}
          variableSpent={snapshot.variableSpent}
          currency={currency}
          hideBalances={hide}
          customCategories={profile.customCategories}
          selectedCategoryId={categoryFilter}
          onSelectCategory={setCategoryFilter}
        />

        {snapshot.categoryBreakdown.length === 0 ? (
          <div className="p-8 text-center text-xs text-text-muted">
            لا توجد مصاريف مسجلة في الدورة الحالية
          </div>
        ) : (
          <div className="divide-y divide-border-subtle">
            {snapshot.categoryBreakdown.map((item) => {
              const cat = getFinanceCategory(item.categoryId, profile.customCategories);
              const isOver = item.pctOfLimit !== null && item.pctOfLimit >= 100;
              const isWarn = item.pctOfLimit !== null && item.pctOfLimit >= 80 && !isOver;
              const barPct =
                item.pctOfLimit !== null ? Math.min(100, item.pctOfLimit) : item.pctOfTotal;

              return (
                <div key={item.categoryId} className="px-4 py-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <FinanceIconTile size="sm">
                        <CategoryIcon
                          categoryId={item.categoryId}
                          customCategories={profile.customCategories}
                          className="size-4"
                        />
                      </FinanceIconTile>
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-text-primary truncate">
                          {cat.labelAr}
                        </div>
                        <div className="text-[11px] text-text-muted tabular-nums">
                          {item.count} عمليات · {item.pctOfTotal}%
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-end">
                        <div className="flex items-baseline justify-end gap-1">
                          <MoneyValue amount={item.spent} currency={currency} hidden={hide} size="sm" />
                          {item.limit > 0 && (
                            <span className="text-[11px] text-text-muted tabular-nums">
                              / {hide ? '•••' : Math.round(item.limit).toLocaleString('en-US')}
                            </span>
                          )}
                        </div>
                        {item.pctOfLimit !== null && (
                          <div
                            className={cn(
                              'text-[10.5px] font-semibold tabular-nums',
                              isOver
                                ? 'text-danger-text'
                                : isWarn
                                  ? 'text-warning-text'
                                  : 'text-text-muted'
                            )}
                          >
                            {item.pctOfLimit}% من السقف
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => openLimitEditor(item.categoryId)}
                        aria-label={`تعديل سقف ${cat.labelAr}`}
                        className="size-8 rounded-lg flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-bg-subtle transition-colors cursor-pointer"
                      >
                        <Pencil className="size-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="relative h-1.5 rounded-full bg-bg-subtle">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all',
                        isOver
                          ? 'bg-danger-base'
                          : isWarn
                            ? 'bg-warning-base'
                            : 'bg-text-primary/70'
                      )}
                      style={{ width: `${barPct}%` }}
                    />
                    {item.limit > 0 && (
                      <div
                        aria-hidden="true"
                        className="absolute -top-[2px] h-2.5 w-0.5 rounded-full bg-text-primary/70"
                        style={{ insetInlineStart: `${snapshot.cycle.timeProgressPct}%` }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Full Transaction Log */}
      <section className="rounded-2xl border border-border-default bg-bg-surface overflow-hidden">
        <div className="px-4 py-3.5 border-b border-border-subtle space-y-3">
          <SectionHeader
            title={`سجل حركات الدورة (${filteredTx.length})`}
            action={
              <button
                type="button"
                onClick={() => setImpulseOnly((prev) => !prev)}
                className={cn(
                  'min-h-8 inline-flex items-center gap-1 rounded-full border px-3 text-[11px] font-semibold cursor-pointer transition-colors',
                  impulseOnly
                    ? 'border-warning-border bg-warning-soft text-warning-text'
                    : 'border-border-default bg-bg-surface text-text-secondary hover:bg-bg-subtle'
                )}
              >
                <Zap className="size-3" />
                <span>الاندفاعية فقط</span>
              </button>
            }
          />

          {/* Search */}
          <div className="relative">
            <Search className="size-4 text-text-muted absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث في المصاريف أو الملاحظات…"
              className="w-full min-h-10 rounded-xl border border-border-default bg-bg-subtle/60 ps-9 pe-3 text-base sm:text-sm text-text-primary placeholder:text-text-muted focus:border-space-primary focus:bg-bg-surface focus:outline-none transition-colors"
            />
          </div>

          {/* Category Filter Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={cn(
                'min-h-8 shrink-0 rounded-full border px-3 text-[11px] font-semibold cursor-pointer transition-colors',
                categoryFilter === 'all'
                  ? 'border-space-border bg-space-soft text-space-text'
                  : 'border-border-default bg-bg-surface text-text-secondary hover:bg-bg-subtle'
              )}
            >
              الكل
            </button>
            {allCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={cn(
                  'min-h-8 shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold cursor-pointer transition-colors',
                  categoryFilter === cat.id
                    ? 'border-space-border bg-space-soft text-space-text'
                    : 'border-border-default bg-bg-surface text-text-secondary hover:bg-bg-subtle'
                )}
              >
                <CategoryIcon
                  categoryId={cat.id}
                  iconKey={cat.iconKey}
                  customCategories={profile.customCategories}
                  className="size-3"
                />
                <span>{cat.labelAr}</span>
              </button>
            ))}
          </div>
        </div>

        {filteredTx.length === 0 ? (
          <div className="p-8 text-center text-xs text-text-muted">
            لا توجد حركات مطابقة للبحث
          </div>
        ) : (
          <div className="divide-y divide-border-subtle">
            {filteredTx.map((tx) => (
              <TransactionRow
                key={tx.id}
                tx={tx}
                currency={currency}
                hideBalances={hide}
                showCategory
                customCategories={profile.customCategories}
                onEdit={onEditTransaction}
                onDelete={setDeletingTx}
              />
            ))}
          </div>
        )}
      </section>

      {/* Edit Category Limit Modal */}
      <ResponsiveOverlay
        open={Boolean(editingLimitCat)}
        onOpenChange={(open) => !open && setEditingLimitCat(null)}
        kind="form"
        title={
          editingLimitCat
            ? `سقف بند: ${getFinanceCategory(editingLimitCat, profile.customCategories).labelAr}`
            : 'تحديد سقف'
        }
        description="اختياري — اتركه فارغاً أو صفراً لإلغاء السقف"
        footer={
          <div className="grid grid-cols-3 gap-2 w-full">
            <button
              type="button"
              onClick={() => setEditingLimitCat(null)}
              className="min-h-11 rounded-xl border border-border-default bg-bg-subtle text-sm font-semibold text-text-secondary cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!editingLimitCat) return;
                await setCategoryBudgetLimit(editingLimitCat, Number(limitText) || 0);
                toast.success('تم تحديث سقف البند');
                setEditingLimitCat(null);
              }}
              className="col-span-2 min-h-11 rounded-xl bg-space-primary text-space-primary-fg text-sm font-bold hover:bg-space-primary-hover transition-colors cursor-pointer"
            >
              حفظ السقف
            </button>
          </div>
        }
      >
        <div className="flex flex-col gap-3 [&>*]:shrink-0 py-1">
          <AmountInput
            label="الحد الشهري المقترح"
            value={limitText}
            onChange={setLimitText}
            currency={currency}
            placeholder="1500"
          />
          {editingLimitCat && (profile.categoryLimits[editingLimitCat] ?? 0) > 0 && (
            <button
              type="button"
              onClick={async () => {
                await setCategoryBudgetLimit(editingLimitCat, 0);
                toast.success('تم إلغاء السقف');
                setEditingLimitCat(null);
              }}
              className="min-h-9 self-start text-xs font-semibold text-danger-text hover:underline cursor-pointer"
            >
              إزالة السقف الحالي
            </button>
          )}
        </div>
      </ResponsiveOverlay>

      {/* Delete Tx Confirm */}
      <ConfirmOverlay
        open={Boolean(deletingTx)}
        onCancel={() => setDeletingTx(null)}
        tone="danger"
        title="حذف الحركة؟"
        description={
          deletingTx
            ? `سيتم حذف "${deletingTx.title}" بقيمة ${Math.round(deletingTx.amount).toLocaleString('en-US')} ${currency}.`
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
    </div>
  );
}
