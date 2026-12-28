import { useEffect, useState, type FormEvent } from 'react';
import { Calendar, Sparkles, StickyNote, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import {
  FormFocusSection,
  FormSectionLauncher,
  FormSegmentedControl,
  FormSummaryPill,
  useFormFocusSection,
} from '../../../components/ui/form-primitives';
import { cn } from '../../../lib/utils';
import { addDaysToLocalDate, getLocalDateString } from '../../../utils/dateUtils';
import {
  FINANCE_CATEGORIES,
  getFinanceCategory,
  parseQuickExpenseInput,
  type FinanceCategoryId,
  type QuickSpendPreset,
} from '../financeModel';
import { addFinanceTransaction } from '../financeRepository';
import { AmountInput, CategoryIcon, FinanceSwitchRow } from './FinanceUI';

export interface QuickExpenseOverlayProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currency: string;
  initialPreset?: QuickSpendPreset | null;
}

const QUICK_AMOUNTS = [50, 100, 200, 500];

export function QuickExpenseOverlay({
  open,
  onOpenChange,
  currency,
  initialPreset = null,
}: QuickExpenseOverlayProps) {
  const todayStr = getLocalDateString();
  const yesterdayStr = addDaysToLocalDate(todayStr, -1);

  const [smartText, setSmartText] = useState('');
  const [amountText, setAmountText] = useState('');
  const [categoryId, setCategoryId] = useState<FinanceCategoryId>('groceries');
  const [isImpulse, setIsImpulse] = useState(false);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [date, setDate] = useState(todayStr);
  const [saving, setSaving] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const focus = useFormFocusSection<'details' | 'date'>(null);

  useEffect(() => {
    if (!open) return;
    setSmartText('');
    setAmountText(initialPreset?.defaultAmount ? String(initialPreset.defaultAmount) : '');
    setCategoryId(initialPreset?.categoryId ?? 'groceries');
    setIsImpulse(Boolean(initialPreset?.isImpulseDefault));
    setTitle(initialPreset?.defaultTitle ?? '');
    setNotes('');
    setDate(getLocalDateString());
    setConfirmDiscardOpen(false);
    focus.closeSection();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialPreset]);

  const isDirty = Boolean(
    amountText.trim() ||
      smartText.trim() ||
      notes.trim() ||
      (title.trim() && title.trim() !== (initialPreset?.defaultTitle ?? ''))
  );

  const requestClose = () => {
    if (saving) return;
    if (isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    onOpenChange(false);
  };

  const handleSmartChange = (value: string) => {
    setSmartText(value);
    const parsed = parseQuickExpenseInput(value);
    if (parsed.amount !== null) setAmountText(String(parsed.amount));
    if (parsed.title) setTitle(parsed.title);
    if (parsed.suggestedCategoryId !== 'other') setCategoryId(parsed.suggestedCategoryId);
  };

  const addDelta = (delta: number) => {
    const current = Number(amountText) || 0;
    setAmountText(String(current + delta));
  };

  const numericAmount = Number(amountText);
  const canSave = Number.isFinite(numericAmount) && numericAmount > 0 && !saving;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSave) {
      toast.error('أدخل مبلغاً صحيحاً أكبر من صفر');
      return;
    }
    setSaving(true);
    try {
      const cat = getFinanceCategory(categoryId);
      const finalTitle = title.trim() || cat.labelAr;
      await addFinanceTransaction({
        kind: 'expense',
        amount: numericAmount,
        title: finalTitle,
        categoryId,
        date: date || todayStr,
        isImpulse,
        notes: notes.trim() || undefined,
      });
      toast.success(
        `تم تسجيل ${Math.round(numericAmount).toLocaleString('en-US')} ${currency} في ${cat.labelAr}`
      );
      onOpenChange(false);
    } catch (err) {
      toast.error('تعذر حفظ المصروف');
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const hasDetails = Boolean(title.trim() || notes.trim());
  const isCustomDate = date !== todayStr;
  const datePresetMode: 'today' | 'yesterday' | 'custom' =
    date === todayStr ? 'today' : date === yesterdayStr ? 'yesterday' : 'custom';

  const launcherItems = [
    ...(!hasDetails && focus.activeSection !== 'details'
      ? [
          {
            key: 'details',
            label: 'وصف أو ملاحظة',
            icon: <StickyNote className="size-3.5" />,
            onClick: () => focus.openSection('details'),
          },
        ]
      : []),
    ...(!isCustomDate && focus.activeSection !== 'date'
      ? [
          {
            key: 'date',
            label: 'تاريخ مختلف',
            icon: <Calendar className="size-3.5" />,
            onClick: () => focus.openSection('date'),
          },
        ]
      : []),
  ];

  return (
    <>
      <ResponsiveOverlay
        open={open}
        onOpenChange={(next) => {
          if (!next) requestClose();
          else onOpenChange(true);
        }}
        kind="form"
        title="تسجيل مصروف"
        description="المبلغ والتصنيف فقط — التفاصيل الإضافية اختيارية"
        footer={
          <div className="grid grid-cols-3 gap-2 w-full">
            <button
              type="button"
              onClick={requestClose}
              className="min-h-11 rounded-xl border border-border-default bg-bg-subtle text-sm font-semibold text-text-secondary hover:text-text-primary cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              form="quick-expense-form"
              disabled={!canSave}
              className="col-span-2 min-h-11 rounded-xl bg-space-primary text-space-primary-fg text-sm font-bold hover:bg-space-primary-hover transition-colors disabled:opacity-45 cursor-pointer"
            >
              {saving
                ? 'جارٍ الحفظ…'
                : `حفظ المصروف${numericAmount > 0 ? ` (${Math.round(numericAmount).toLocaleString('en-US')})` : ''}`}
            </button>
          </div>
        }
      >
        <form
          id="quick-expense-form"
          onSubmit={handleSubmit}
          className="flex flex-col gap-4 [&>*]:shrink-0"
        >
          {/* Smart 1-line input */}
          <div className="relative">
            <Sparkles className="size-4 text-text-muted absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
            <input
              type="text"
              value={smartText}
              onChange={(e) => handleSmartChange(e.target.value)}
              placeholder="إدخال ذكي: مثال «أوبر 120» أو «سوبرماركت 450»"
              className="w-full min-h-11 rounded-xl border border-border-default bg-bg-subtle/60 ps-9 pe-3 text-base sm:text-sm text-text-primary placeholder:text-text-muted focus:border-space-primary focus:bg-bg-surface focus:outline-none transition-colors"
            />
          </div>

          {/* Amount Input + Quick Increments */}
          <div className="space-y-2">
            <AmountInput
              label="المبلغ"
              value={amountText}
              onChange={setAmountText}
              currency={currency}
            />
            <div className="grid grid-cols-4 gap-2">
              {QUICK_AMOUNTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => addDelta(val)}
                  className="min-h-9 rounded-xl border border-border-default bg-bg-surface text-xs font-semibold tabular-nums text-text-secondary hover:border-space-border hover:bg-space-soft hover:text-space-text transition-colors cursor-pointer"
                >
                  +{val}
                </button>
              ))}
            </div>
          </div>

          {/* Category Grid (Monochrome Lucide) */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-text-secondary">التصنيف</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {FINANCE_CATEGORIES.map((cat) => {
                const selected = categoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={cn(
                      'min-h-10 flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer text-start',
                      selected
                        ? 'border-space-border bg-space-soft text-space-text font-semibold'
                        : 'border-border-default bg-bg-surface text-text-secondary hover:bg-bg-subtle'
                    )}
                  >
                    <CategoryIcon categoryId={cat.id} className="size-3.5 shrink-0" />
                    <span className="truncate">{cat.labelAr}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Impulse Switch */}
          <FinanceSwitchRow
            icon={<Zap />}
            label="شراء اندفاعي / غير مخطط"
            description="يُحسب في كاشف التسريب الشهري"
            checked={isImpulse}
            onChange={setIsImpulse}
          />

          {/* Progressive Sub-Sheets */}
          {(hasDetails || focus.activeSection === 'details') && (
            <FormFocusSection
              title="وصف أو ملاحظة"
              icon={<StickyNote className="size-4" />}
              open={focus.isOpen('details')}
              onOpen={() => focus.openSection('details')}
              onDone={focus.closeSection}
              onClear={() => {
                setTitle('');
                setNotes('');
              }}
              isEmptyOptional={!hasDetails}
              summary={
                title.trim() ? (
                  <FormSummaryPill tone="primary">{title.trim()}</FormSummaryPill>
                ) : notes.trim() ? (
                  <FormSummaryPill tone="neutral">ملاحظة</FormSummaryPill>
                ) : undefined
              }
            >
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-text-secondary">وصف مختصر</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="مثال: مشتريات من السوبرماركت"
                    className="w-full min-h-11 rounded-xl border border-border-default bg-bg-surface px-3.5 text-base sm:text-sm text-text-primary focus:border-space-primary focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-text-secondary">ملاحظة</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="تفاصيل إضافية (اختياري)"
                    className="w-full rounded-xl border border-border-default bg-bg-surface p-3 text-base sm:text-sm text-text-primary focus:border-space-primary focus:outline-none"
                  />
                </div>
              </div>
            </FormFocusSection>
          )}

          {(isCustomDate || focus.activeSection === 'date') && (
            <FormFocusSection
              title="التاريخ"
              icon={<Calendar className="size-4" />}
              open={focus.isOpen('date')}
              onOpen={() => focus.openSection('date')}
              onDone={focus.closeSection}
              onClear={() => setDate(todayStr)}
              isEmptyOptional={!isCustomDate}
              summary={<FormSummaryPill tone="primary">{date}</FormSummaryPill>}
            >
              <div className="space-y-3">
                <FormSegmentedControl
                  columns={2}
                  value={datePresetMode === 'yesterday' ? 'yesterday' : 'today'}
                  onChange={(val) => setDate(val === 'yesterday' ? yesterdayStr : todayStr)}
                  options={[
                    { value: 'today', label: 'اليوم' },
                    { value: 'yesterday', label: 'أمس' },
                  ]}
                />
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-text-secondary">أو اختر تاريخاً محدداً</label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value || todayStr)}
                    className="w-full min-h-11 rounded-xl border border-border-default bg-bg-surface px-3.5 text-base sm:text-sm tabular-nums text-text-primary focus:border-space-primary focus:outline-none"
                  />
                </div>
              </div>
            </FormFocusSection>
          )}

          <FormSectionLauncher items={launcherItems} />
        </form>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={confirmDiscardOpen}
        onCancel={() => setConfirmDiscardOpen(false)}
        tone="warning"
        title="تجاهل التعديلات؟"
        description="لديك بيانات غير محفوظة في نموذج المصروف."
        confirmLabel="تجاهل"
        cancelLabel="متابعة الإدخال"
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          onOpenChange(false);
        }}
      />
    </>
  );
}
