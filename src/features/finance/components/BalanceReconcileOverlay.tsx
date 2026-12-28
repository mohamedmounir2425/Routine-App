import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowDownRight, ArrowUpRight, CheckCircle2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { cn } from '../../../lib/utils';
import { computeReconciliationDiff, type CycleSnapshot } from '../financeEngine';
import { applyBalanceReconciliation } from '../financeRepository';
import { AmountInput, FinanceIconTile, MoneyValue } from './FinanceUI';

export interface BalanceReconcileOverlayProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  snapshot: CycleSnapshot;
  currency: string;
  hideBalances: boolean;
  todayStr: string;
}

export function BalanceReconcileOverlay({
  open,
  onOpenChange,
  snapshot,
  currency,
  hideBalances,
  todayStr,
}: BalanceReconcileOverlayProps) {
  const [mode, setMode] = useState<'total_in_hand' | 'spendable_only'>('total_in_hand');
  const [actualText, setActualText] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMode('total_in_hand');
    setActualText('');
    setConfirmDiscardOpen(false);
  }, [open]);

  const requestClose = () => {
    if (saving) return;
    if (actualText.trim()) {
      setConfirmDiscardOpen(true);
      return;
    }
    onOpenChange(false);
  };

  const expectedValue =
    mode === 'total_in_hand'
      ? snapshot.expectedTotalCashInHand
      : Math.max(0, snapshot.safeToSpend);

  const hasInput =
    actualText.trim() !== '' && Number.isFinite(Number(actualText)) && Number(actualText) >= 0;

  const preview = useMemo(() => {
    if (!hasInput) return null;
    return computeReconciliationDiff(snapshot, Number(actualText), mode);
  }, [hasInput, snapshot, actualText, mode]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!preview || saving) return;
    setSaving(true);
    try {
      const tx = await applyBalanceReconciliation(preview, todayStr);
      if (!tx) {
        toast.success('الرصيد مطابق تماماً ولا يحتاج إلى تعديل');
      } else if (preview.adjustmentKind === 'reconcile_adjustment') {
        toast.success(
          `تم تحديث الرصيد وتسجيل فرق ${Math.round(preview.diff).toLocaleString('en-US')} ${currency} كمصروف غير مصنف`
        );
      } else {
        toast.success(
          `تم تحديث الرصيد وتسجيل فائض ${Math.round(Math.abs(preview.diff)).toLocaleString('en-US')} ${currency}`
        );
      }
      onOpenChange(false);
    } catch (err) {
      toast.error('تعذر تحديث الرصيد');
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
        title="تحديث الرصيد الفعلي"
        description="أدخل المبلغ الموجود معك حالياً وسيُحسب الفرق تلقائياً"
        icon={
          <FinanceIconTile size="md">
            <RefreshCw className="size-4" />
          </FinanceIconTile>
        }
        footer={
          <div className="grid grid-cols-3 gap-2 w-full">
            <button
              type="button"
              onClick={requestClose}
              className="min-h-11 rounded-xl border border-border-default bg-bg-subtle text-sm font-semibold text-text-secondary cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              form="reconcile-form"
              disabled={!preview || saving}
              className="col-span-2 min-h-11 rounded-xl bg-space-primary text-space-primary-fg text-sm font-bold hover:bg-space-primary-hover transition-colors disabled:opacity-45 cursor-pointer"
            >
              {saving ? 'جارٍ التحديث…' : 'اعتماد الرصيد الجديد'}
            </button>
          </div>
        }
      >
        <form
          id="reconcile-form"
          onSubmit={handleSubmit}
          className="flex flex-col gap-4 [&>*]:shrink-0"
        >
          {/* Mode Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode('total_in_hand')}
              className={cn(
                'min-h-12 rounded-xl border px-3.5 py-2.5 text-start transition-colors cursor-pointer',
                mode === 'total_in_hand'
                  ? 'border-space-border bg-space-soft text-space-text'
                  : 'border-border-default bg-bg-surface text-text-secondary hover:bg-bg-subtle'
              )}
            >
              <div className="text-xs font-bold">إجمالي الموجود معي</div>
              <div className="text-[11px] opacity-80 mt-0.5">كاش + بنك قبل دفع باقي الالتزامات</div>
            </button>
            <button
              type="button"
              onClick={() => setMode('spendable_only')}
              className={cn(
                'min-h-12 rounded-xl border px-3.5 py-2.5 text-start transition-colors cursor-pointer',
                mode === 'spendable_only'
                  ? 'border-space-border bg-space-soft text-space-text'
                  : 'border-border-default bg-bg-surface text-text-secondary hover:bg-bg-subtle'
              )}
            >
              <div className="text-xs font-bold">المتاح للصرف فقط</div>
              <div className="text-[11px] opacity-80 mt-0.5">بعد استبعاد الجمعيات والفواتير</div>
            </button>
          </div>

          {/* Expected Balance Strip */}
          <div className="rounded-xl border border-border-subtle bg-bg-subtle/60 px-3.5 py-3 flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-text-muted">المتوقع حسب السجل</span>
            <MoneyValue amount={expectedValue} currency={currency} hidden={hideBalances} size="md" />
          </div>

          {/* Actual Amount Input */}
          <AmountInput
            label="المبلغ الفعلي معك الآن"
            value={actualText}
            onChange={setActualText}
            currency={currency}
            placeholder={String(Math.round(expectedValue))}
          />

          {/* Live Diff Preview */}
          {preview && (
            <div
              className={cn(
                'rounded-2xl border p-4 space-y-2.5',
                preview.adjustmentKind === 'exact'
                  ? 'border-success-border bg-success-soft/60 text-success-text'
                  : preview.adjustmentKind === 'reconcile_adjustment'
                    ? 'border-warning-border bg-warning-soft/60 text-warning-text'
                    : 'border-info-border bg-info-soft/60 text-info-text'
              )}
            >
              <div className="flex items-center gap-2 text-xs font-semibold">
                {preview.adjustmentKind === 'exact' && (
                  <>
                    <CheckCircle2 className="size-4 shrink-0" />
                    <span>الرصيد مطابق تماماً — لا يوجد فرق</span>
                  </>
                )}
                {preview.adjustmentKind === 'reconcile_adjustment' && (
                  <>
                    <ArrowDownRight className="size-4 shrink-0" />
                    <span className="inline-flex items-baseline gap-1">
                      <span>سيُسجّل فرق</span>
                      <MoneyValue amount={preview.diff} currency={currency} size="xs" />
                      <span>كمصروف غير مصنف</span>
                    </span>
                  </>
                )}
                {preview.adjustmentKind === 'income' && (
                  <>
                    <ArrowUpRight className="size-4 shrink-0" />
                    <span className="inline-flex items-baseline gap-1">
                      <span>فائض</span>
                      <MoneyValue amount={Math.abs(preview.diff)} currency={currency} size="xs" />
                      <span>سيُضاف لدخل الدورة</span>
                    </span>
                  </>
                )}
              </div>

              <div className="pt-2 border-t border-current/15 flex items-center justify-between text-xs">
                <span className="opacity-85 tabular-nums">
                  المسموح اليومي ({snapshot.cycle.daysRemaining} يوم متبقي)
                </span>
                <MoneyValue amount={preview.projectedDailyAllowance} currency={currency} size="sm" />
              </div>
            </div>
          )}
        </form>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={confirmDiscardOpen}
        onCancel={() => setConfirmDiscardOpen(false)}
        tone="warning"
        title="تجاهل التعديل؟"
        description="لم يتم اعتماد تحديث الرصيد بعد."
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
