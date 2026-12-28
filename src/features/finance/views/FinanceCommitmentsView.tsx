import { useMemo, useState } from 'react';
import {
  Bookmark,
  CalendarClock,
  Check,
  Gift,
  Pencil,
  PiggyBank,
  Plus,
  Target,
  Trash2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmOverlay } from '../../../components/ui/ResponsiveOverlay';
import { cn } from '../../../lib/utils';
import { type CycleSnapshot } from '../financeEngine';
import {
  COMMITMENT_KIND_META,
  type FinanceCommitment,
  type FinanceCommitmentKind,
  type FinanceProfile,
  type FinanceVault,
  type FinanceWishlistItem,
} from '../financeModel';
import { deleteFinanceCommitment, toggleCommitmentPaid } from '../financeRepository';
import { CommitmentModal } from '../components/CommitmentModal';
import { GameyaPayoutPlannerOverlay } from '../components/GameyaPayoutPlannerOverlay';
import {
  CommitmentKindIcon,
  FinanceIconTile,
  MoneyValue,
  SectionHeader,
  StatusPill,
} from '../components/FinanceUI';

export interface FinanceCommitmentsViewProps {
  profile: FinanceProfile;
  commitments: FinanceCommitment[];
  vaults: FinanceVault[];
  wishlist: FinanceWishlistItem[];
  snapshot: CycleSnapshot;
}

type FilterId = 'all' | 'gameya' | 'installment' | 'bills';

export function FinanceCommitmentsView({
  profile,
  commitments,
  vaults,
  wishlist,
  snapshot,
}: FinanceCommitmentsViewProps) {
  const [filter, setFilter] = useState<FilterId>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FinanceCommitment | null>(null);
  const [defaultKind, setDefaultKind] = useState<FinanceCommitmentKind>('bill');
  const [deleting, setDeleting] = useState<FinanceCommitment | null>(null);
  const [planningGameya, setPlanningGameya] = useState<FinanceCommitment | null>(null);

  const hide = profile.hideBalances;
  const currency = profile.currency;
  const cycleKey = snapshot.cycle.cycleKey;

  const counts = useMemo(() => {
    const gameya = commitments.filter((c) => c.kind === 'gameya').length;
    const installment = commitments.filter((c) => c.kind === 'installment').length;
    const bills = commitments.filter(
      (c) => c.kind === 'bill' || c.kind === 'allowance' || c.kind === 'subscription'
    ).length;
    return { all: commitments.length, gameya, installment, bills };
  }, [commitments]);

  const filtered = useMemo(() => {
    const sorted = [...commitments].sort(
      (a, b) => Number(b.isActive) - Number(a.isActive) || a.dueDay - b.dueDay
    );
    if (filter === 'gameya') return sorted.filter((c) => c.kind === 'gameya');
    if (filter === 'installment') return sorted.filter((c) => c.kind === 'installment');
    if (filter === 'bills') {
      return sorted.filter(
        (c) => c.kind === 'bill' || c.kind === 'allowance' || c.kind === 'subscription'
      );
    }
    return sorted;
  }, [commitments, filter]);

  const openAdd = (kind: FinanceCommitmentKind = 'bill') => {
    setEditing(null);
    setDefaultKind(kind);
    setModalOpen(true);
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <SectionHeader
        title="الالتزامات والجمعيات"
        subtitle="تُحجز تلقائياً من الدخل الشهري قبل حساب المتاح للصرف"
        action={
          <button
            type="button"
            onClick={() =>
              openAdd(
                filter === 'gameya' ? 'gameya' : filter === 'installment' ? 'installment' : 'bill'
              )
            }
            className="min-h-9 inline-flex items-center gap-1.5 rounded-xl bg-space-primary px-3.5 text-xs font-bold text-space-primary-fg hover:bg-space-primary-hover transition-colors cursor-pointer"
          >
            <Plus className="size-3.5" strokeWidth={2.4} />
            <span>إضافة التزام</span>
          </button>
        }
      />

      {/* Unified 3-column Summary Bar */}
      <div className="grid grid-cols-3 [&>*:not(:first-child)]:border-s [&>*:not(:first-child)]:border-border-subtle rounded-2xl border border-border-default bg-bg-surface py-3.5 px-2">
        <div className="px-2 text-center space-y-0.5">
          <div className="text-[11px] font-medium text-text-muted">الإجمالي الشهري</div>
          <MoneyValue amount={snapshot.totalCommitments} currency={currency} hidden={hide} size="md" />
        </div>
        <div className="px-2 text-center space-y-0.5">
          <div className="text-[11px] font-medium text-text-muted">المدفوع</div>
          <MoneyValue
            amount={snapshot.paidCommitmentsTotal}
            currency={currency}
            hidden={hide}
            size="md"
            tone="positive"
          />
        </div>
        <div className="px-2 text-center space-y-0.5">
          <div className="text-[11px] font-medium text-text-muted">المتبقي</div>
          <MoneyValue
            amount={snapshot.unpaidCommitmentsTotal}
            currency={currency}
            hidden={hide}
            size="md"
            tone="muted"
          />
        </div>
      </div>

      {/* Filter Chips */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            { id: 'all', label: 'الكل', count: counts.all },
            { id: 'gameya', label: 'الجمعيات', count: counts.gameya },
            { id: 'installment', label: 'الأقساط', count: counts.installment },
            { id: 'bills', label: 'الفواتير والثوابت', count: counts.bills },
          ] as const
        ).map((chip) => (
          <button
            key={chip.id}
            type="button"
            onClick={() => setFilter(chip.id)}
            className={cn(
              'min-h-9 shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors cursor-pointer',
              filter === chip.id
                ? 'border-space-border bg-space-soft text-space-text'
                : 'border-border-default bg-bg-surface text-text-secondary hover:bg-bg-subtle'
            )}
          >
            <span>{chip.label}</span>
            <span className="text-[10.5px] opacity-70 tabular-nums">{chip.count}</span>
          </button>
        ))}
      </div>

      {/* Cards Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border-strong bg-bg-surface p-8 text-center space-y-3">
          <FinanceIconTile size="lg" className="mx-auto">
            <Users className="size-5" />
          </FinanceIconTile>
          <p className="text-xs font-medium text-text-muted">لا توجد التزامات في هذا القسم حالياً</p>
          <button
            type="button"
            onClick={() =>
              openAdd(
                filter === 'gameya' ? 'gameya' : filter === 'installment' ? 'installment' : 'bill'
              )
            }
            className="min-h-9 rounded-xl border border-border-default bg-bg-subtle px-4 text-xs font-semibold text-text-primary hover:bg-bg-surface transition-colors cursor-pointer"
          >
            إضافة أول التزام
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
          {filtered.map((item) => {
            const meta = COMMITMENT_KIND_META[item.kind];
            const isPaid = item.paidCycles.includes(cycleKey);
            const gameyaTotal = item.totalMonths ?? 0;
            const gameyaPaid = item.paidMonthsCount ?? 0;
            const gameyaPct =
              gameyaTotal > 0 ? Math.min(100, Math.round((gameyaPaid / gameyaTotal) * 100)) : 0;
            const payout = item.kind === 'gameya' && gameyaTotal > 0 ? item.amount * gameyaTotal : 0;
            const allocations = item.payoutAllocations ?? [];
            const allocatedSum = allocations.reduce((s, a) => s + a.amount, 0);

            return (
              <div
                key={item.id}
                className={cn(
                  'rounded-2xl border border-border-default bg-bg-surface p-4 flex flex-col gap-3 transition-opacity',
                  !item.isActive && 'opacity-55'
                )}
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <FinanceIconTile size="md">
                      <CommitmentKindIcon kind={item.kind} className="size-4" />
                    </FinanceIconTile>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <h3 className="text-sm font-bold text-text-primary truncate">{item.title}</h3>
                        {isPaid && (
                          <StatusPill tone="success" dot>
                            مدفوع
                          </StatusPill>
                        )}
                      </div>
                      <div className="text-[11px] text-text-muted tabular-nums mt-0.5">
                        {meta.labelAr} · يوم {item.dueDay}
                        {!item.isActive ? ' · متوقف' : ''}
                      </div>
                    </div>
                  </div>

                  <div className="text-end shrink-0">
                    <MoneyValue amount={item.amount} currency={currency} hidden={hide} size="sm" />
                    <div className="text-[10.5px] text-text-muted mt-0.5">شهرياً</div>
                  </div>
                </div>

                {/* Gam'eya Inset Section */}
                {item.kind === 'gameya' && gameyaTotal > 0 && (
                  <div className="rounded-xl bg-bg-subtle/60 border border-border-subtle p-3 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-text-secondary font-medium tabular-nums">
                        {gameyaPaid} من {gameyaTotal} شهور
                        {item.countsAsSavings !== false && (
                          <span className="text-text-muted"> · ادخار إجباري</span>
                        )}
                      </span>
                      {item.myTurnMonth && (
                        <span className="text-[11px] font-semibold text-text-primary tabular-nums inline-flex items-baseline gap-1">
                          <span>دورك شهر {item.myTurnMonth} ·</span>
                          <MoneyValue amount={payout} currency={currency} hidden={hide} size="xs" tone="accent" />
                        </span>
                      )}
                    </div>

                    <div className="h-1.5 rounded-full bg-bg-surface overflow-hidden">
                      <div
                        className="h-full rounded-full bg-space-primary transition-all"
                        style={{ width: `${gameyaPct}%` }}
                      />
                    </div>

                    {item.organizer && (
                      <div className="text-[11px] text-text-muted">المنظّم: {item.organizer}</div>
                    )}

                    {/* Planned Payout Allocations */}
                    {allocations.length > 0 && (
                      <div className="pt-2 border-t border-border-subtle space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-text-muted">
                          <span>توزيع القبض</span>
                          <span className="tabular-nums">
                            موزّع {hide ? '•••' : Math.round(allocatedSum).toLocaleString('en-US')} من{' '}
                            {hide ? '•••' : Math.round(payout).toLocaleString('en-US')}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {allocations.slice(0, 4).map((alloc) => {
                            const Icon =
                              alloc.targetType === 'vault'
                                ? PiggyBank
                                : alloc.targetType === 'wishlist'
                                  ? Gift
                                  : Bookmark;
                            return (
                              <span
                                key={alloc.id}
                                className="inline-flex items-center gap-1 rounded-lg bg-bg-surface border border-border-subtle px-2 py-1 text-[10.5px] font-medium text-text-secondary"
                              >
                                <Icon className="size-3 text-text-muted shrink-0" />
                                <span className="truncate max-w-28">{alloc.label}</span>
                                <span className="text-text-primary font-semibold tabular-nums">
                                  {hide ? '•••' : Math.round(alloc.amount).toLocaleString('en-US')}
                                </span>
                              </span>
                            );
                          })}
                          {allocations.length > 4 && (
                            <span className="inline-flex items-center rounded-lg bg-bg-surface border border-border-subtle px-2 py-1 text-[10.5px] text-text-muted tabular-nums">
                              +{allocations.length - 4}
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Installment Remaining Strip */}
                {item.kind === 'installment' && typeof item.remainingMonths === 'number' && (
                  <div className="flex items-center gap-2 rounded-xl bg-bg-subtle/60 border border-border-subtle px-3 py-2 text-xs text-text-secondary">
                    <CalendarClock className="size-3.5 text-text-muted shrink-0" />
                    {item.remainingMonths > 0 ? (
                      <span className="tabular-nums">
                        متبقي {item.remainingMonths} شهور ثم يتحرر{' '}
                        <MoneyValue amount={item.amount} currency={currency} hidden={hide} size="xs" /> شهرياً
                      </span>
                    ) : (
                      <span className="text-success-text font-medium">
                        اكتمل سداد الأقساط — يمكنك إيقاف الالتزام
                      </span>
                    )}
                  </div>
                )}

                {item.notes && (
                  <p className="text-[11px] text-text-muted leading-relaxed">{item.notes}</p>
                )}

                {/* Footer */}
                <div className="pt-3 border-t border-border-subtle flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={async () => {
                        const paidNow = await toggleCommitmentPaid(item.id, cycleKey);
                        toast.success(
                          paidNow
                            ? `تم تسجيل سداد "${item.title}"`
                            : `تم إلغاء حالة سداد "${item.title}"`
                        );
                      }}
                      className={cn(
                        'min-h-9 inline-flex items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors cursor-pointer',
                        isPaid
                          ? 'border-success-border bg-success-soft text-success-text'
                          : 'border-border-default bg-bg-surface text-text-primary hover:border-space-border hover:bg-space-soft hover:text-space-text'
                      )}
                    >
                      <Check className="size-3.5" />
                      <span>{isPaid ? 'مدفوع' : 'علّم كمدفوع'}</span>
                    </button>

                    {item.kind === 'gameya' &&
                      gameyaTotal > 0 &&
                      (item.payoutReceived ? (
                        <StatusPill tone="success" icon={<Check />}>
                          تم التوزيع
                        </StatusPill>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPlanningGameya(item)}
                          className="min-h-9 inline-flex items-center gap-1.5 rounded-xl border border-border-default bg-bg-surface px-3 text-xs font-semibold text-text-secondary hover:bg-bg-subtle hover:text-text-primary transition-colors cursor-pointer"
                        >
                          <Target className="size-3.5" />
                          <span>خطة القبض</span>
                        </button>
                      ))}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(item);
                        setModalOpen(true);
                      }}
                      aria-label="تعديل"
                      className="size-8 rounded-lg flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-bg-subtle transition-colors cursor-pointer"
                    >
                      <Pencil className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(item)}
                      aria-label="حذف"
                      className="size-8 rounded-lg flex items-center justify-center text-text-muted hover:text-danger-text hover:bg-danger-soft transition-colors cursor-pointer"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <CommitmentModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        editing={editing}
        defaultKind={defaultKind}
        currency={currency}
      />

      <GameyaPayoutPlannerOverlay
        open={Boolean(planningGameya)}
        onOpenChange={(open) => !open && setPlanningGameya(null)}
        commitment={planningGameya}
        vaults={vaults}
        wishlist={wishlist}
        currency={currency}
        hideBalances={hide}
      />

      <ConfirmOverlay
        open={Boolean(deleting)}
        onCancel={() => setDeleting(null)}
        tone="danger"
        title="حذف الالتزام؟"
        description={deleting ? `سيتم حذف "${deleting.title}" من الالتزامات الشهرية.` : undefined}
        confirmLabel="حذف"
        cancelLabel="إلغاء"
        onConfirm={async () => {
          if (!deleting) return;
          await deleteFinanceCommitment(deleting.id);
          toast.success('تم حذف الالتزام');
          setDeleting(null);
        }}
      />
    </div>
  );
}
