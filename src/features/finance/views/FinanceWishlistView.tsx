import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Link2,
  Lock,
  Pencil,
  PiggyBank,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { cn } from '../../../lib/utils';
import { evaluateWishlistItem, type CycleSnapshot } from '../financeEngine';
import {
  WISHLIST_PRIORITY_META,
  WISHLIST_TIER_META,
  type FinanceProfile,
  type FinanceVault,
  type FinanceWishlistItem,
  type FinanceWishlistStatus,
} from '../financeModel';
import {
  deleteFinanceVault,
  deleteWishlistItem,
  depositToVault,
  markWishlistBought,
  markWishlistSkipped,
  toggleWishlistRewardUnlocked,
} from '../financeRepository';
import { VaultModal } from '../components/VaultModal';
import { WishlistModal } from '../components/WishlistModal';
import {
  AmountInput,
  FinanceIconTile,
  MoneyValue,
  SectionHeader,
  StatusPill,
  VaultIcon,
  WishlistTierIcon,
} from '../components/FinanceUI';

export interface FinanceWishlistViewProps {
  profile: FinanceProfile;
  vaults: FinanceVault[];
  wishlist: FinanceWishlistItem[];
  snapshot: CycleSnapshot;
  todayStr: string;
}

const PRIORITY_TONE_MAP = {
  must: 'danger' as const,
  soon: 'warning' as const,
  later: 'neutral' as const,
};

export function FinanceWishlistView({
  profile,
  vaults,
  wishlist,
  snapshot,
  todayStr,
}: FinanceWishlistViewProps) {
  const [vaultModalOpen, setVaultModalOpen] = useState(false);
  const [editingVault, setEditingVault] = useState<FinanceVault | null>(null);
  const [deletingVault, setDeletingVault] = useState<FinanceVault | null>(null);
  const [depositVault, setDepositVault] = useState<FinanceVault | null>(null);
  const [depositAmount, setDepositAmount] = useState('500');

  const [wishFilter, setWishFilter] = useState<'active' | FinanceWishlistStatus>('active');
  const [wishModalOpen, setWishModalOpen] = useState(false);
  const [editingWish, setEditingWish] = useState<FinanceWishlistItem | null>(null);
  const [deletingWish, setDeletingWish] = useState<FinanceWishlistItem | null>(null);
  const [buyingWish, setBuyingWish] = useState<FinanceWishlistItem | null>(null);

  const hide = profile.hideBalances;
  const currency = profile.currency;

  const totalSaved = vaults.reduce((s, v) => s + v.currentAmount, 0);
  const skippedSaved = wishlist
    .filter((w) => w.status === 'skipped')
    .reduce((s, w) => s + w.estimatedPrice, 0);

  const wishCounts = useMemo(
    () => ({
      active: wishlist.filter((w) => w.status === 'waiting' || w.status === 'cooling').length,
      cooling: wishlist.filter((w) => w.status === 'cooling').length,
      bought: wishlist.filter((w) => w.status === 'bought').length,
      skipped: wishlist.filter((w) => w.status === 'skipped').length,
    }),
    [wishlist]
  );

  const filteredWish = useMemo(() => {
    if (wishFilter === 'active') {
      return wishlist.filter((w) => w.status === 'waiting' || w.status === 'cooling');
    }
    return wishlist.filter((w) => w.status === wishFilter);
  }, [wishlist, wishFilter]);

  return (
    <div className="space-y-6">
      {/* SECTION 1: SAVINGS VAULTS */}
      <section className="space-y-3.5">
        <SectionHeader
          icon={<PiggyBank className="size-4" />}
          title="الحصالات وصناديق الادخار"
          subtitle={
            <span className="inline-flex items-baseline gap-1">
              <span>إجمالي المدخر:</span>
              <MoneyValue amount={totalSaved} currency={currency} hidden={hide} size="xs" tone="accent" />
            </span>
          }
          action={
            <button
              type="button"
              onClick={() => {
                setEditingVault(null);
                setVaultModalOpen(true);
              }}
              className="min-h-9 inline-flex items-center gap-1.5 rounded-xl bg-space-primary px-3.5 text-xs font-bold text-space-primary-fg hover:bg-space-primary-hover transition-colors cursor-pointer"
            >
              <Plus className="size-3.5" strokeWidth={2.4} />
              <span>حصالة جديدة</span>
            </button>
          }
        />

        {vaults.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border-strong bg-bg-surface p-7 text-center text-xs text-text-muted">
            لا توجد حصالات حالياً — أنشئ صندوق طوارئ أو هدف تدّخر له شهرياً.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {vaults.map((vault) => {
              const pct =
                vault.targetAmount > 0
                  ? Math.min(100, Math.round((vault.currentAmount / vault.targetAmount) * 100))
                  : 0;
              const backingList = snapshot.vaultPayoutBacking[vault.id] ?? [];
              const backingTotal = backingList.reduce((s, b) => s + b.amount, 0);

              return (
                <div
                  key={vault.id}
                  className="rounded-2xl border border-border-default bg-bg-surface p-4 space-y-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <FinanceIconTile size="md">
                        <VaultIcon icon={vault.icon} className="size-4" />
                      </FinanceIconTile>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <h3 className="text-sm font-bold text-text-primary truncate">{vault.title}</h3>
                          {vault.isEmergency && (
                            <StatusPill tone="neutral" icon={<ShieldCheck />}>
                              طوارئ
                            </StatusPill>
                          )}
                          {vault.linkedPlanId && (
                            <StatusPill tone="neutral" icon={<Link2 />}>
                              مرتبط بخطة
                            </StatusPill>
                          )}
                        </div>
                        <div className="text-[11px] text-text-muted mt-0.5 inline-flex items-baseline gap-1">
                          <span>حصة شهرية</span>
                          <MoneyValue
                            amount={vault.monthlyTarget}
                            currency={currency}
                            hidden={hide}
                            size="xs"
                            tone="muted"
                          />
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-semibold tabular-nums text-text-muted shrink-0">
                      {pct}%
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="h-2 rounded-full bg-bg-subtle overflow-hidden">
                      <div
                        className="h-full rounded-full bg-space-primary transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <MoneyValue amount={vault.currentAmount} currency={currency} hidden={hide} size="sm" />
                      <span className="inline-flex items-baseline gap-1 text-[11px] text-text-muted">
                        <span>من</span>
                        <MoneyValue
                          amount={vault.targetAmount}
                          currency={currency}
                          hidden={hide}
                          size="xs"
                          tone="muted"
                        />
                      </span>
                    </div>
                  </div>

                  {backingTotal > 0 && (
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-space-text">
                      <Users className="size-3.5 shrink-0" />
                      <span className="tabular-nums">
                        +{hide ? '•••' : Math.round(backingTotal).toLocaleString('en-US')} {currency} مخططة من قبض{' '}
                        {backingList[0].commitmentTitle}
                        {backingList[0].myTurnMonth ? ` · شهر ${backingList[0].myTurnMonth}` : ''}
                      </span>
                    </div>
                  )}

                  <div className="pt-3 border-t border-border-subtle flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDepositAmount(String(vault.monthlyTarget > 0 ? vault.monthlyTarget : 500));
                        setDepositVault(vault);
                      }}
                      className="min-h-9 inline-flex items-center gap-1.5 rounded-xl border border-border-default bg-bg-surface px-3 text-xs font-semibold text-text-primary hover:border-space-border hover:bg-space-soft hover:text-space-text transition-colors cursor-pointer"
                    >
                      <Plus className="size-3.5" />
                      <span>إيداع</span>
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingVault(vault);
                          setVaultModalOpen(true);
                        }}
                        aria-label="تعديل"
                        className="size-8 rounded-lg flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-bg-subtle transition-colors cursor-pointer"
                      >
                        <Pencil className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingVault(vault)}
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
      </section>

      {/* Subtle Divider */}
      <div className="border-t border-border-subtle" />

      {/* SECTION 2: WISHLIST */}
      <section className="space-y-3.5">
        <SectionHeader
          icon={<ShoppingBag className="size-4" />}
          title="قائمة عايز أجيبه"
          subtitle={
            skippedSaved > 0 ? (
              <span className="inline-flex items-baseline gap-1">
                <span>تم توفير</span>
                <MoneyValue amount={skippedSaved} currency={currency} hidden={hide} size="xs" tone="positive" />
                <span>بتراجعك عن مشتريات غير ضرورية</span>
              </span>
            ) : (
              'رتّب أهدافك الشرائية وقارنها بالمتاح قبل الشراء'
            )
          }
          action={
            <button
              type="button"
              onClick={() => {
                setEditingWish(null);
                setWishModalOpen(true);
              }}
              className="min-h-9 inline-flex items-center gap-1.5 rounded-xl border border-border-default bg-bg-surface px-3.5 text-xs font-semibold text-text-primary hover:bg-bg-subtle transition-colors cursor-pointer"
            >
              <Plus className="size-3.5" />
              <span>إضافة هدف</span>
            </button>
          }
        />

        {/* Status filter */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {(
            [
              { id: 'active', label: 'المنتظرة', count: wishCounts.active },
              { id: 'cooling', label: 'فترة تفكير', count: wishCounts.cooling },
              { id: 'bought', label: 'تم الشراء', count: wishCounts.bought },
              { id: 'skipped', label: 'تم التوفير', count: wishCounts.skipped },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setWishFilter(tab.id)}
              className={cn(
                'min-h-9 shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold cursor-pointer transition-colors',
                wishFilter === tab.id
                  ? 'border-space-border bg-space-soft text-space-text'
                  : 'border-border-default bg-bg-surface text-text-secondary hover:bg-bg-subtle'
              )}
            >
              <span>{tab.label}</span>
              <span className="text-[10.5px] opacity-70 tabular-nums">{tab.count}</span>
            </button>
          ))}
        </div>

        {filteredWish.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border-strong bg-bg-surface p-7 text-center text-xs text-text-muted">
            لا توجد عناصر في هذا التبويب حالياً
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredWish.map((item) => {
              const priority = WISHLIST_PRIORITY_META[item.priority];
              const tierKey = item.tier ?? 'quick_reward';
              const tierMeta = WISHLIST_TIER_META[tierKey];
              const backing = snapshot.wishlistPayoutBacking[item.id] ?? [];
              const evalInfo = evaluateWishlistItem(item, snapshot.safeToSpend, Date.now(), backing);
              const isActive = item.status === 'waiting' || item.status === 'cooling';

              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-border-default bg-bg-surface p-4 flex flex-col gap-3"
                >
                  {/* Top Row */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusPill tone={PRIORITY_TONE_MAP[item.priority]}>
                          {priority.labelAr}
                        </StatusPill>
                        {evalInfo.isCoolingActive && (
                          <StatusPill tone="info" icon={<Clock />}>
                            {evalInfo.coolingHoursLeft} ساعة
                          </StatusPill>
                        )}
                      </div>
                      <h3 className="text-sm font-bold text-text-primary">{item.title}</h3>
                      <div className="flex items-center gap-1.5 text-[11px] text-text-muted">
                        <WishlistTierIcon tier={tierKey} className="size-3.5 shrink-0" />
                        <span>{tierMeta.labelAr}</span>
                        {(item.linkedMilestoneId || item.linkedRewardId) && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-text-secondary">
                              <Link2 className="size-3" />
                              <span>مرتبط بالخطط</span>
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <MoneyValue amount={item.estimatedPrice} currency={currency} hidden={hide} size="sm" />
                      {(item.savedAmount ?? 0) > 0 && (
                        <div className="text-[11px] text-text-muted inline-flex items-baseline gap-1.5">
                          <span>مدخر</span>
                          <MoneyValue
                            amount={item.savedAmount ?? 0}
                            currency={currency}
                            hidden={hide}
                            size="xs"
                            tone="accent"
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {item.notes && (
                    <p className="text-[11px] text-text-muted leading-relaxed">{item.notes}</p>
                  )}

                  {/* Verdict Line (Calm single-row indicator) */}
                  {isActive && (
                    <div className="space-y-2">
                      <div
                        className={cn(
                          'flex items-start gap-2 text-xs font-medium',
                          evalInfo.verdict === 'backed_by_gameya'
                            ? 'text-space-text'
                            : evalInfo.verdict === 'safe'
                              ? 'text-success-text'
                              : evalInfo.verdict === 'tight'
                                ? 'text-warning-text'
                                : 'text-text-secondary'
                        )}
                      >
                        {evalInfo.verdict === 'backed_by_gameya' ? (
                          <Users className="size-3.5 mt-0.5 shrink-0" />
                        ) : evalInfo.verdict === 'safe' ? (
                          <CheckCircle2 className="size-3.5 mt-0.5 shrink-0" />
                        ) : evalInfo.verdict === 'tight' ? (
                          <AlertCircle className="size-3.5 mt-0.5 shrink-0" />
                        ) : (
                          <Clock className="size-3.5 mt-0.5 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div>{evalInfo.verdictLabelAr}</div>
                          {evalInfo.backingLabelAr && (
                            <div className="text-[11px] text-text-muted mt-0.5">{evalInfo.backingLabelAr}</div>
                          )}
                        </div>
                      </div>

                      {item.rewardTrigger?.trim() && (
                        <div className="rounded-xl bg-bg-subtle/60 border border-border-subtle px-3 py-2 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0 text-[11px]">
                            {item.rewardUnlocked ? (
                              <Trophy className="size-3.5 text-warning-text shrink-0" />
                            ) : (
                              <Lock className="size-3.5 text-text-muted shrink-0" />
                            )}
                            <span className="font-medium text-text-secondary truncate">
                              {item.rewardUnlocked ? 'المكافأة مفتوحة' : item.rewardTrigger}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              const unlocked = await toggleWishlistRewardUnlocked(item.id);
                              toast.success(
                                unlocked
                                  ? `تم فتح مكافأة "${item.title}"`
                                  : 'تم إغلاق شرط المكافأة'
                              );
                            }}
                            className={cn(
                              'min-h-7 shrink-0 rounded-lg border px-2.5 text-[10.5px] font-semibold cursor-pointer transition-colors',
                              item.rewardUnlocked
                                ? 'border-success-border bg-success-soft text-success-text'
                                : 'border-border-default bg-bg-surface text-text-secondary hover:text-text-primary'
                            )}
                          >
                            {item.rewardUnlocked ? 'مفتوحة' : 'فتح المكافأة'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Footer */}
                  <div className="mt-auto pt-3 border-t border-border-subtle flex items-center justify-between gap-2">
                    {isActive ? (
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setBuyingWish(item)}
                          className="min-h-8 inline-flex items-center gap-1 rounded-lg border border-border-default bg-bg-surface px-2.5 text-[11px] font-semibold text-text-primary hover:border-space-border hover:bg-space-soft hover:text-space-text transition-colors cursor-pointer"
                        >
                          <ShoppingBag className="size-3" />
                          <span>تم الشراء</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await markWishlistSkipped(item.id);
                            toast.success(
                              `تم توفير ${Math.round(item.estimatedPrice).toLocaleString('en-US')} ${currency}`
                            );
                          }}
                          className="min-h-8 inline-flex items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold text-text-secondary hover:bg-bg-subtle hover:text-success-text transition-colors cursor-pointer"
                        >
                          <Check className="size-3" />
                          <span>صرفت نظر</span>
                        </button>
                      </div>
                    ) : (
                      <StatusPill tone={item.status === 'bought' ? 'neutral' : 'success'} icon={<Check />}>
                        {item.status === 'bought' ? 'تم الشراء' : 'تم التوفير'}
                      </StatusPill>
                    )}

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingWish(item);
                          setWishModalOpen(true);
                        }}
                        aria-label="تعديل"
                        className="size-8 rounded-lg flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-bg-subtle transition-colors cursor-pointer"
                      >
                        <Pencil className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingWish(item)}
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
      </section>

      {/* Deposit Overlay */}
      <ResponsiveOverlay
        open={Boolean(depositVault)}
        onOpenChange={(open) => !open && setDepositVault(null)}
        kind="form"
        title={depositVault ? `إيداع في ${depositVault.title}` : 'إيداع'}
        footer={
          <div className="grid grid-cols-3 gap-2 w-full">
            <button
              type="button"
              onClick={() => setDepositVault(null)}
              className="min-h-11 rounded-xl border border-border-default bg-bg-subtle text-sm font-semibold text-text-secondary cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!depositVault) return;
                const val = Number(depositAmount);
                if (!Number.isFinite(val) || val <= 0) {
                  toast.error('أدخل مبلغاً صحيحاً');
                  return;
                }
                await depositToVault(depositVault.id, val, todayStr);
                toast.success(
                  `تم إيداع ${Math.round(val).toLocaleString('en-US')} ${currency} في ${depositVault.title}`
                );
                setDepositVault(null);
              }}
              className="col-span-2 min-h-11 rounded-xl bg-space-primary text-space-primary-fg text-sm font-bold hover:bg-space-primary-hover transition-colors cursor-pointer"
            >
              تأكيد الإيداع
            </button>
          </div>
        }
      >
        <div className="flex flex-col gap-4 [&>*]:shrink-0 py-1">
          <AmountInput
            label="مبلغ الإيداع"
            value={depositAmount}
            onChange={setDepositAmount}
            currency={currency}
          />
          <div className="flex flex-wrap gap-2">
            {[500, 1000].map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setDepositAmount(String(val))}
                className="min-h-9 rounded-xl border border-border-default bg-bg-subtle px-3 text-xs font-semibold tabular-nums text-text-secondary hover:text-text-primary cursor-pointer"
              >
                {val.toLocaleString('en-US')} {currency}
              </button>
            ))}
            {depositVault && depositVault.monthlyTarget > 0 && (
              <button
                type="button"
                onClick={() => setDepositAmount(String(depositVault.monthlyTarget))}
                className="min-h-9 rounded-xl border border-border-default bg-bg-subtle px-3 text-xs font-semibold tabular-nums text-text-secondary hover:text-text-primary cursor-pointer"
              >
                الحصة الشهرية ({depositVault.monthlyTarget.toLocaleString('en-US')})
              </button>
            )}
          </div>
          <p className="text-[11px] text-text-muted leading-relaxed">
            إذا كان للصندوق حصة شهرية، لا يُخصم الإيداع مرتين من المتاح للصرف.
          </p>
        </div>
      </ResponsiveOverlay>

      {/* Modals */}
      <VaultModal open={vaultModalOpen} onOpenChange={setVaultModalOpen} editing={editingVault} currency={currency} />
      <WishlistModal open={wishModalOpen} onOpenChange={setWishModalOpen} editing={editingWish} currency={currency} />

      <ConfirmOverlay
        open={Boolean(buyingWish)}
        onCancel={() => setBuyingWish(null)}
        tone="primary"
        title="تسجيلها كمصروف؟"
        description={
          buyingWish
            ? `سيتم تسجيل "${buyingWish.title}" كمصروف بقيمة ${Math.round(buyingWish.estimatedPrice).toLocaleString('en-US')} ${currency} ونقلها إلى تم الشراء.`
            : undefined
        }
        confirmLabel="تسجيل كمصروف"
        cancelLabel="إلغاء"
        onConfirm={async () => {
          if (!buyingWish) return;
          await markWishlistBought(buyingWish.id, true, todayStr);
          toast.success('تم تسجيل الشراء وإضافته لمصاريف الدورة');
          setBuyingWish(null);
        }}
      />

      <ConfirmOverlay
        open={Boolean(deletingVault)}
        onCancel={() => setDeletingVault(null)}
        tone="danger"
        title="حذف الحصالة؟"
        description={deletingVault ? `سيتم حذف "${deletingVault.title}".` : undefined}
        confirmLabel="حذف"
        cancelLabel="إلغاء"
        onConfirm={async () => {
          if (!deletingVault) return;
          await deleteFinanceVault(deletingVault.id);
          toast.success('تم حذف الحصالة');
          setDeletingVault(null);
        }}
      />

      <ConfirmOverlay
        open={Boolean(deletingWish)}
        onCancel={() => setDeletingWish(null)}
        tone="danger"
        title="حذف من القائمة؟"
        description={deletingWish ? `سيتم حذف "${deletingWish.title}".` : undefined}
        confirmLabel="حذف"
        cancelLabel="إلغاء"
        onConfirm={async () => {
          if (!deletingWish) return;
          await deleteWishlistItem(deletingWish.id);
          toast.success('تم الحذف');
          setDeletingWish(null);
        }}
      />
    </div>
  );
}
