import { useEffect, useState } from 'react';
import { Bookmark, CheckCircle2, Gift, PiggyBank, Plus, Target, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { FormSegmentedControl } from '../../../components/ui/form-primitives';
import { cn } from '../../../lib/utils';
import type {
  FinanceCommitment,
  FinanceVault,
  FinanceWishlistItem,
  GameyaAllocation,
} from '../financeModel';
import {
  distributeGameyaPayout,
  updateCommitmentPayoutAllocations,
} from '../financeRepository';
import { FinanceIconTile, MoneyValue } from './FinanceUI';

export interface GameyaPayoutPlannerOverlayProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  commitment: FinanceCommitment | null;
  vaults: FinanceVault[];
  wishlist: FinanceWishlistItem[];
  currency: string;
  hideBalances: boolean;
}

export function GameyaPayoutPlannerOverlay({
  open,
  onOpenChange,
  commitment,
  vaults,
  wishlist,
  currency,
  hideBalances,
}: GameyaPayoutPlannerOverlayProps) {
  const [allocations, setAllocations] = useState<GameyaAllocation[]>([]);
  const [targetType, setTargetType] = useState<'vault' | 'wishlist' | 'custom'>('vault');
  const [selectedTargetId, setSelectedTargetId] = useState<string>('');
  const [customLabel, setCustomLabel] = useState('');
  const [amountText, setAmountText] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDistributeOpen, setConfirmDistributeOpen] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const activeWish = wishlist.filter((w) => w.status === 'waiting' || w.status === 'cooling');

  useEffect(() => {
    if (!open || !commitment) return;
    setAllocations(commitment.payoutAllocations ?? []);
    setTargetType('vault');
    setSelectedTargetId(vaults[0]?.id ?? '');
    setCustomLabel('');
    setAmountText('');
    setConfirmDiscardOpen(false);
    setConfirmDistributeOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, commitment?.id]);

  if (!commitment) return null;

  const isDirty =
    JSON.stringify(allocations) !== JSON.stringify(commitment.payoutAllocations ?? []);

  const requestClose = () => {
    if (saving) return;
    if (isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    onOpenChange(false);
  };

  const totalPayout = commitment.amount * (commitment.totalMonths ?? 0);
  const allocatedSum = allocations.reduce((s, a) => s + a.amount, 0);
  const remaining = totalPayout - allocatedSum;
  const allocatedPct =
    totalPayout > 0 ? Math.min(100, Math.round((allocatedSum / totalPayout) * 100)) : 0;

  const handleTargetTypeChange = (next: 'vault' | 'wishlist' | 'custom') => {
    setTargetType(next);
    if (next === 'vault') {
      setSelectedTargetId(vaults[0]?.id ?? '');
      setAmountText('');
    } else if (next === 'wishlist') {
      const first = activeWish[0];
      setSelectedTargetId(first?.id ?? '');
      if (first) {
        const rem = Math.max(0, first.estimatedPrice - (first.savedAmount ?? 0));
        setAmountText(String(rem));
      } else {
        setAmountText('');
      }
    } else {
      setSelectedTargetId('');
      setAmountText('');
    }
  };

  const handlePickTarget = (id: string) => {
    setSelectedTargetId(id);
    if (targetType === 'wishlist') {
      const wish = activeWish.find((w) => w.id === id);
      if (wish) {
        const rem = Math.max(0, wish.estimatedPrice - (wish.savedAmount ?? 0));
        setAmountText(String(rem));
      }
    }
  };

  const handleAddAllocation = () => {
    const num = Math.round(Number(amountText) || 0);
    if (num <= 0) {
      toast.error('أدخل مبلغاً صحيحاً للتخصيص');
      return;
    }
    let label = customLabel.trim();
    let targetId: string | null = null;
    if (targetType === 'vault') {
      const vault = vaults.find((v) => v.id === selectedTargetId);
      if (!vault) {
        toast.error('اختر حصالة أولاً');
        return;
      }
      label = label || vault.title;
      targetId = vault.id;
    } else if (targetType === 'wishlist') {
      const wish = activeWish.find((w) => w.id === selectedTargetId);
      if (!wish) {
        toast.error('اختر عنصراً من قائمة عايز أجيبه');
        return;
      }
      label = label || wish.title;
      targetId = wish.id;
    } else if (!label) {
      toast.error('أدخل اسم البند');
      return;
    }

    const next: GameyaAllocation = {
      id: `ga_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      targetType,
      targetId,
      label,
      amount: num,
    };
    setAllocations((prev) => [...prev, next]);
    setCustomLabel('');
    setAmountText('');
  };

  const handleRemove = (id: string) => {
    setAllocations((prev) => prev.filter((a) => a.id !== id));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateCommitmentPayoutAllocations(commitment.id, allocations);
      toast.success('تم حفظ خطة توزيع قبض الجمعية');
      onOpenChange(false);
    } catch (err) {
      toast.error('تعذر حفظ الخطة');
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDistribute = async () => {
    setSaving(true);
    try {
      await updateCommitmentPayoutAllocations(commitment.id, allocations);
      const result = await distributeGameyaPayout(commitment.id);
      toast.success(
        result.totalDistributed > 0
          ? `تم توزيع ${Math.round(result.totalDistributed).toLocaleString('en-US')} ${currency} على ${result.distributedCount} أهداف وحصالات`
          : 'تم تعليم قبض الجمعية كمستلم'
      );
      setConfirmDistributeOpen(false);
      onOpenChange(false);
    } catch (err) {
      toast.error('تعذر توزيع القبض');
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <ResponsiveOverlay
        open={open}
        onOpenChange={(next) => {
          if (!next) requestClose();
          else onOpenChange(true);
        }}
        kind="form"
        title={`خطة قبض: ${commitment.title}`}
        description={
          commitment.myTurnMonth
            ? `دورك الشهر ${commitment.myTurnMonth} — وزّع المبلغ على أهدافك قبل موعد الاستلام`
            : 'خطط لتوزيع مبلغ الجمعية على حصالاتك وأهدافك'
        }
        icon={
          <FinanceIconTile size="md">
            <Target className="size-4" />
          </FinanceIconTile>
        }
        footer={
          <div className="flex flex-col gap-2 w-full">
            {!commitment.payoutReceived && allocations.length > 0 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmDistributeOpen(true)}
                className="min-h-10 w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-space-border bg-space-soft text-space-text text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="size-4" />
                <span>تأكيد استلام القبض وتوزيعه على الأهداف</span>
              </button>
            )}
            <div className="grid grid-cols-3 gap-2 w-full">
              <button
                type="button"
                onClick={requestClose}
                className="min-h-11 rounded-xl border border-border-default bg-bg-subtle text-sm font-semibold text-text-secondary cursor-pointer"
              >
                إغلاق
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="col-span-2 min-h-11 rounded-xl bg-space-primary text-space-primary-fg text-sm font-bold hover:bg-space-primary-hover transition-colors disabled:opacity-45 cursor-pointer"
              >
                {saving ? 'جارٍ الحفظ…' : 'حفظ خطة التوزيع'}
              </button>
            </div>
          </div>
        }
      >
        <div className="flex flex-col gap-4 [&>*]:shrink-0">
          {/* Neutral 3-column Summary Bar */}
          <div className="rounded-2xl border border-border-default bg-bg-subtle/60 p-3.5 space-y-2.5">
            <div className="grid grid-cols-3 [&>*:not(:first-child)]:border-s [&>*:not(:first-child)]:border-border-subtle text-center">
              <div className="px-1 space-y-0.5">
                <div className="text-[10.5px] font-medium text-text-muted">إجمالي القبض</div>
                <MoneyValue amount={totalPayout} currency={currency} hidden={hideBalances} size="xs" />
              </div>
              <div className="px-1 space-y-0.5">
                <div className="text-[10.5px] font-medium text-text-muted">تم توزيعه</div>
                <MoneyValue
                  amount={allocatedSum}
                  currency={currency}
                  hidden={hideBalances}
                  size="xs"
                  tone="accent"
                />
              </div>
              <div className="px-1 space-y-0.5">
                <div className="text-[10.5px] font-medium text-text-muted">المتبقي</div>
                <MoneyValue
                  amount={remaining}
                  currency={currency}
                  hidden={hideBalances}
                  size="xs"
                  tone={remaining < 0 ? 'negative' : 'default'}
                />
              </div>
            </div>
            <div className="h-1.5 rounded-full bg-bg-surface overflow-hidden">
              <div
                className={cn(
                  'h-full rounded-full transition-all',
                  remaining < 0 ? 'bg-danger-base' : 'bg-space-primary'
                )}
                style={{ width: `${allocatedPct}%` }}
              />
            </div>
          </div>

          {/* Current Allocations List */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-text-secondary">
              التوزيعات المخططة ({allocations.length})
            </div>
            {allocations.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border-strong p-4 text-center text-xs text-text-muted">
                لم تُضف بنوداً لتوزيع قبض الجمعية بعد.
              </div>
            ) : (
              <div className="rounded-2xl border border-border-default bg-bg-surface divide-y divide-border-subtle overflow-hidden">
                {allocations.map((alloc) => {
                  const Icon =
                    alloc.targetType === 'vault'
                      ? PiggyBank
                      : alloc.targetType === 'wishlist'
                        ? Gift
                        : Bookmark;
                  return (
                    <div
                      key={alloc.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FinanceIconTile size="sm">
                          <Icon className="size-3.5" />
                        </FinanceIconTile>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-text-primary truncate">
                            {alloc.label}
                          </div>
                          <div className="text-[10.5px] text-text-muted">
                            {alloc.targetType === 'vault'
                              ? 'تحويل لحصالة'
                              : alloc.targetType === 'wishlist'
                                ? 'تغطية هدف شرائي'
                                : 'بند مخصص'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <MoneyValue
                          amount={alloc.amount}
                          currency={currency}
                          hidden={hideBalances}
                          size="xs"
                          tone="accent"
                        />
                        {!commitment.payoutReceived && (
                          <button
                            type="button"
                            onClick={() => handleRemove(alloc.id)}
                            aria-label="حذف"
                            className="size-7 rounded-lg flex items-center justify-center text-text-muted hover:text-danger-text hover:bg-danger-soft cursor-pointer"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Add New Allocation */}
          {!commitment.payoutReceived && (
            <div className="rounded-2xl border border-border-default bg-bg-subtle/50 p-3.5 space-y-3">
              <div className="text-xs font-bold text-text-primary">إضافة بند للخطة</div>

              <FormSegmentedControl
                columns={3}
                value={targetType}
                onChange={handleTargetTypeChange}
                options={[
                  { value: 'vault', label: 'حصالة', icon: <PiggyBank /> },
                  { value: 'wishlist', label: 'عايز أجيبه', icon: <Gift /> },
                  { value: 'custom', label: 'مخصص', icon: <Bookmark /> },
                ]}
              />

              {targetType === 'vault' && (
                <div className="flex flex-wrap gap-1.5">
                  {vaults.length === 0 ? (
                    <span className="text-[11px] text-text-muted">لا توجد حصالات حالياً</span>
                  ) : (
                    vaults.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => handlePickTarget(v.id)}
                        className={cn(
                          'min-h-8 rounded-full border px-3 text-[11px] font-semibold cursor-pointer transition-colors',
                          selectedTargetId === v.id
                            ? 'border-space-border bg-space-soft text-space-text'
                            : 'border-border-default bg-bg-surface text-text-secondary hover:bg-bg-subtle'
                        )}
                      >
                        {v.title}
                      </button>
                    ))
                  )}
                </div>
              )}

              {targetType === 'wishlist' && (
                <div className="flex flex-wrap gap-1.5">
                  {activeWish.length === 0 ? (
                    <span className="text-[11px] text-text-muted">
                      لا توجد عناصر منتظرة في القائمة
                    </span>
                  ) : (
                    activeWish.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => handlePickTarget(w.id)}
                        className={cn(
                          'min-h-8 rounded-full border px-3 text-[11px] font-semibold cursor-pointer transition-colors',
                          selectedTargetId === w.id
                            ? 'border-space-border bg-space-soft text-space-text'
                            : 'border-border-default bg-bg-surface text-text-secondary hover:bg-bg-subtle'
                        )}
                      >
                        {w.title}
                      </button>
                    ))
                  )}
                </div>
              )}

              {targetType === 'custom' && (
                <input
                  type="text"
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  placeholder="مثال: صيانة، هدية، سداد التزام"
                  className="w-full min-h-10 rounded-xl border border-border-default bg-bg-surface px-3 text-base sm:text-sm text-text-primary focus:border-space-primary focus:outline-none"
                />
              )}

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  value={amountText}
                  onChange={(e) => setAmountText(e.target.value)}
                  placeholder={remaining > 0 ? `متبقي ${Math.round(remaining)}` : 'المبلغ'}
                  className="flex-1 min-h-10 rounded-xl border border-border-default bg-bg-surface px-3 text-base sm:text-sm font-bold tabular-nums text-text-primary focus:border-space-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddAllocation}
                  className="min-h-10 inline-flex items-center gap-1 rounded-xl border border-border-default bg-bg-surface px-3.5 text-xs font-semibold text-text-primary hover:bg-bg-subtle cursor-pointer shrink-0"
                >
                  <Plus className="size-3.5" />
                  <span>إضافة</span>
                </button>
              </div>
            </div>
          )}

          {commitment.payoutReceived && (
            <div className="rounded-xl border border-success-border bg-success-soft/60 p-3 flex items-center justify-center gap-2 text-xs font-semibold text-success-text">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>تم استلام قبض الجمعية وتوزيعه على أهدافك بالفعل</span>
            </div>
          )}
        </div>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={confirmDistributeOpen}
        onCancel={() => setConfirmDistributeOpen(false)}
        tone="primary"
        title="توزيع قبض الجمعية الآن؟"
        description={`سيتم إضافة المبالغ المخصصة إلى أرصدة الحصالات والمدخر في عناصر "عايز أجيبه"، وتعليم قبض "${commitment.title}" كمستلم.`}
        confirmLabel="تأكيد التوزيع"
        cancelLabel="إلغاء"
        busy={saving}
        onConfirm={() => void handleConfirmDistribute()}
      />

      <ConfirmOverlay
        open={confirmDiscardOpen}
        onCancel={() => setConfirmDiscardOpen(false)}
        tone="warning"
        title="تجاهل التعديلات؟"
        description="لديك تغييرات غير محفوظة في خطة توزيع القبض."
        confirmLabel="تجاهل"
        cancelLabel="متابعة"
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          onOpenChange(false);
        }}
      />
    </>
  );
}
