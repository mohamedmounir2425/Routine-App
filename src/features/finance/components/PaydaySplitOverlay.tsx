import { useEffect, useState, type FormEvent } from 'react';
import { Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { FormSegmentedControl } from '../../../components/ui/form-primitives';
import { getCycleInfo } from '../financeEngine';
import type { FinanceProfile } from '../financeModel';
import { runPaydaySplit } from '../financeRepository';
import { AmountInput, FinanceIconTile, MoneyValue } from './FinanceUI';

export interface PaydaySplitOverlayProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: FinanceProfile;
  totalCommitments: number;
  plannedSavings: number;
  todayStr: string;
}

export function PaydaySplitOverlay({
  open,
  onOpenChange,
  profile,
  totalCommitments,
  plannedSavings,
  todayStr,
}: PaydaySplitOverlayProps) {
  const [incomeText, setIncomeText] = useState(String(profile.monthlyIncome || ''));
  const [incomeType, setIncomeType] = useState<'fixed' | 'variable'>(profile.incomeType);
  const [paydayDay, setPaydayDay] = useState(profile.paydayDay);
  const [saving, setSaving] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setIncomeText(profile.monthlyIncome > 0 ? String(profile.monthlyIncome) : '');
    setIncomeType(profile.incomeType);
    setPaydayDay(profile.paydayDay);
    setConfirmDiscardOpen(false);
  }, [open, profile]);

  const isDirty =
    (Number(incomeText) || 0) !== profile.monthlyIncome ||
    incomeType !== profile.incomeType ||
    paydayDay !== profile.paydayDay;

  const requestClose = () => {
    if (saving) return;
    if (isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    onOpenChange(false);
  };

  const incomeNum = Math.max(0, Number(incomeText) || 0);
  const previewCycle = getCycleInfo(todayStr, paydayDay);
  const safeBudget = incomeNum - totalCommitments - plannedSavings;
  const dailyAllowance =
    safeBudget > 0 ? Math.floor(safeBudget / Math.max(1, previewCycle.daysRemaining)) : 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (incomeNum <= 0) {
      toast.error('أدخل قيمة الدخل الشهري');
      return;
    }
    setSaving(true);
    try {
      await runPaydaySplit({
        monthlyIncome: incomeNum,
        incomeType,
        paydayDay,
        todayStr,
      });
      toast.success('تم اعتماد تقسيمة الدورة الشهرية');
      onOpenChange(false);
    } catch (err) {
      toast.error('تعذر حفظ تقسيمة القبض');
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
        title="تقسيمة يوم القبض"
        description="تُخصم الالتزامات والجمعيات وحصص الادخار ويُحسب صافي الصرف الآمن"
        icon={
          <FinanceIconTile size="md">
            <Wallet className="size-4" />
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
              form="payday-split-form"
              disabled={incomeNum <= 0 || saving}
              className="col-span-2 min-h-11 rounded-xl bg-space-primary text-space-primary-fg text-sm font-bold hover:bg-space-primary-hover transition-colors disabled:opacity-45 cursor-pointer"
            >
              {saving ? 'جارٍ الاعتماد…' : 'اعتماد تقسيمة الشهر'}
            </button>
          </div>
        }
      >
        <form
          id="payday-split-form"
          onSubmit={handleSubmit}
          className="flex flex-col gap-4 [&>*]:shrink-0"
        >
          <FormSegmentedControl
            columns={2}
            value={incomeType}
            onChange={setIncomeType}
            options={[
              { value: 'fixed', label: 'راتب شهري ثابت' },
              { value: 'variable', label: 'دخل متغير / حر' },
            ]}
          />

          <AmountInput
            label="إجمالي الدخل الشهري"
            value={incomeText}
            onChange={setIncomeText}
            currency={profile.currency}
            placeholder="16000"
          />

          {/* Payday Slider */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-text-secondary">يوم بداية الدورة (القبض)</span>
              <span className="rounded-lg border border-border-default bg-bg-subtle px-2.5 py-0.5 text-xs font-bold tabular-nums text-text-primary">
                يوم {paydayDay}
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={28}
              value={Math.min(28, paydayDay)}
              onChange={(e) => setPaydayDay(Number(e.target.value))}
              className="w-full accent-[var(--space-primary)]"
            />
            <p className="text-[11px] text-text-muted tabular-nums">
              الدورة الحالية: {previewCycle.startDate} — {previewCycle.endDate} ({previewCycle.daysRemaining} يوم متبقي)
            </p>
          </div>

          {/* Neutral Ledger Breakdown */}
          <div className="rounded-2xl border border-border-default bg-bg-subtle/50 p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-text-secondary">الدخل الشهري</span>
              <MoneyValue amount={incomeNum} currency={profile.currency} size="xs" />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-text-secondary">الالتزامات والجمعيات</span>
              <MoneyValue amount={totalCommitments} currency={profile.currency} sign="minus" size="xs" tone="muted" />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-text-secondary">حصص الحصالات</span>
              <MoneyValue amount={plannedSavings} currency={profile.currency} sign="minus" size="xs" tone="muted" />
            </div>
            <div className="pt-2.5 border-t border-border-default flex items-center justify-between">
              <span className="font-bold text-text-primary">الصافي المتاح للصرف</span>
              <MoneyValue
                amount={safeBudget}
                currency={profile.currency}
                size="md"
                tone={safeBudget >= 0 ? 'accent' : 'negative'}
              />
            </div>
            {safeBudget > 0 && (
              <div className="text-[11px] text-text-muted text-center bg-bg-surface rounded-xl py-2 border border-border-subtle inline-flex items-baseline justify-center gap-1 w-full">
                <span>النصيب اليومي الآمن:</span>
                <MoneyValue amount={dailyAllowance} currency={profile.currency} size="xs" tone="default" />
                <span>/ يوم</span>
              </div>
            )}
          </div>
        </form>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={confirmDiscardOpen}
        onCancel={() => setConfirmDiscardOpen(false)}
        tone="warning"
        title="تجاهل التعديلات؟"
        description="لديك تعديلات غير محفوظة على تقسيمة القبض."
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
