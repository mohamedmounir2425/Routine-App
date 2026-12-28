import { useEffect, useState, type FormEvent } from 'react';
import { Calendar, CreditCard, Plus, Sparkles, StickyNote, Zap } from 'lucide-react';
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
  getAllFinanceCategories,
  getFinanceCategory,
  parseQuickExpenseInput,
  PAYMENT_METHOD_META,
  type CustomFinanceCategory,
  type CustomFinanceCategoryIconKey,
  type FinanceCategoryId,
  type FinancePaymentMethod,
  type FinanceTransaction,
  type QuickSpendPreset,
} from '../financeModel';
import {
  addCustomFinanceCategory,
  addFinanceTransaction,
  updateFinanceTransaction,
} from '../financeRepository';
import {
  AmountInput,
  CategoryIcon,
  CUSTOM_CATEGORY_ICON_OPTIONS,
  FinanceSwitchRow,
} from './FinanceUI';

export interface QuickExpenseOverlayProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currency: string;
  customCategories?: readonly CustomFinanceCategory[];
  initialPreset?: QuickSpendPreset | null;
  editing?: FinanceTransaction | null;
  defaultKind?: 'expense' | 'income';
}

const QUICK_AMOUNTS = [50, 100, 200, 500];
const PAYMENT_METHODS: FinancePaymentMethod[] = ['cash', 'bank', 'instapay', 'card'];

export function QuickExpenseOverlay({
  open,
  onOpenChange,
  currency,
  customCategories,
  initialPreset = null,
  editing = null,
  defaultKind = 'expense',
}: QuickExpenseOverlayProps) {
  const todayStr = getLocalDateString();
  const yesterdayStr = addDaysToLocalDate(todayStr, -1);

  const [txKind, setTxKind] = useState<'expense' | 'income'>(defaultKind);
  const [smartText, setSmartText] = useState('');
  const [amountText, setAmountText] = useState('');
  const [categoryId, setCategoryId] = useState<FinanceCategoryId>('groceries');
  const [isImpulse, setIsImpulse] = useState(false);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [date, setDate] = useState(todayStr);
  const [paymentMethod, setPaymentMethod] = useState<FinancePaymentMethod | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [initialSnapshot, setInitialSnapshot] = useState('');
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatIcon, setNewCatIcon] = useState<CustomFinanceCategoryIconKey>('tag');
  const [savingCat, setSavingCat] = useState(false);

  const allCategories = getAllFinanceCategories(customCategories);

  const focus = useFormFocusSection<'details' | 'date' | 'payment'>(null);

  useEffect(() => {
    if (!open) return;
    const initKind: 'expense' | 'income' = editing
      ? editing.kind === 'income'
        ? 'income'
        : 'expense'
      : defaultKind;
    const initAmount = editing
      ? String(editing.amount)
      : initialPreset?.defaultAmount
        ? String(initialPreset.defaultAmount)
        : '';
    const initCat: FinanceCategoryId = editing
      ? editing.categoryId
      : (initialPreset?.categoryId ?? (initKind === 'income' ? 'other' : 'groceries'));
    const initImpulse = editing ? Boolean(editing.isImpulse) : Boolean(initialPreset?.isImpulseDefault);
    const initTitle = editing ? editing.title : (initialPreset?.defaultTitle ?? '');
    const initNotes = editing?.notes ?? '';
    const initDate = editing?.date ?? getLocalDateString();
    const initPayment = editing?.paymentMethod ?? null;

    setTxKind(initKind);
    setSmartText('');
    setAmountText(initAmount);
    setCategoryId(initCat);
    setIsImpulse(initImpulse);
    setTitle(initTitle);
    setNotes(initNotes);
    setDate(initDate);
    setPaymentMethod(initPayment);
    setInitialSnapshot(
      JSON.stringify({
        txKind: initKind,
        amountText: initAmount,
        categoryId: initCat,
        isImpulse: initImpulse,
        title: initTitle,
        notes: initNotes,
        date: initDate,
        paymentMethod: initPayment,
      })
    );
    setConfirmDiscardOpen(false);
    setCreatingCategory(false);
    setNewCatName('');
    setNewCatIcon('tag');
    focus.closeSection();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialPreset, editing, defaultKind]);

  const isDirty =
    Boolean(smartText.trim()) ||
    JSON.stringify({
      txKind,
      amountText,
      categoryId,
      isImpulse,
      title,
      notes,
      date,
      paymentMethod,
    }) !== initialSnapshot;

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
  const isIncome = txKind === 'income';

  const handleAddCustomCategory = async () => {
    const trimmed = newCatName.trim();
    if (!trimmed) {
      toast.error('اكتب اسم التصنيف أولاً');
      return;
    }
    setSavingCat(true);
    try {
      const created = await addCustomFinanceCategory({
        labelAr: trimmed,
        iconKey: newCatIcon,
      });
      setCategoryId(created.id);
      setCreatingCategory(false);
      setNewCatName('');
      setNewCatIcon('tag');
      toast.success(`تم إضافة تصنيف "${created.labelAr}"`);
    } catch (err) {
      toast.error('تعذر إضافة التصنيف');
      console.error(err);
    } finally {
      setSavingCat(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSave) {
      toast.error('أدخل مبلغاً صحيحاً أكبر من صفر');
      return;
    }
    setSaving(true);
    try {
      const cat = getFinanceCategory(categoryId, customCategories);
      const finalTitle = title.trim() || (isIncome ? 'دخل إضافي' : cat.labelAr);

      if (editing) {
        await updateFinanceTransaction(editing.id, {
          kind: txKind,
          amount: numericAmount,
          title: finalTitle,
          categoryId: isIncome ? 'other' : categoryId,
          date: date || todayStr,
          isImpulse: isIncome ? false : isImpulse,
          paymentMethod,
          notes: notes.trim(),
        });
        toast.success('تم تحديث الحركة');
      } else {
        await addFinanceTransaction({
          kind: txKind,
          amount: numericAmount,
          title: finalTitle,
          categoryId: isIncome ? 'other' : categoryId,
          date: date || todayStr,
          isImpulse: isIncome ? false : isImpulse,
          paymentMethod,
          sourceType: 'manual',
          notes: notes.trim() || undefined,
        });
        toast.success(
          isIncome
            ? `تم إضافة دخل إضافي ${Math.round(numericAmount).toLocaleString('en-US')} ${currency}`
            : `تم تسجيل ${Math.round(numericAmount).toLocaleString('en-US')} ${currency} في ${cat.labelAr}`
        );
      }
      onOpenChange(false);
    } catch (err) {
      toast.error('تعذر حفظ الحركة');
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const hasDetails = Boolean(title.trim() || notes.trim());
  const isCustomDate = date !== todayStr;
  const hasPayment = Boolean(paymentMethod);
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
    ...(!hasPayment && focus.activeSection !== 'payment'
      ? [
          {
            key: 'payment',
            label: 'طريقة الدفع',
            icon: <CreditCard className="size-3.5" />,
            onClick: () => focus.openSection('payment'),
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

  const modalTitle = editing
    ? 'تعديل الحركة'
    : isIncome
      ? 'تسجيل دخل إضافي'
      : 'تسجيل مصروف';

  return (
    <>
      <ResponsiveOverlay
        open={open}
        onOpenChange={(next) => {
          if (!next) requestClose();
          else onOpenChange(true);
        }}
        kind="form"
        title={modalTitle}
        description={
          isIncome
            ? 'فريلانس، بونص، أو أي دخل إضافي يُضاف تلقائياً لمتاح الدورة'
            : 'المبلغ والتصنيف فقط — التفاصيل الإضافية اختيارية'
        }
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
                : `${editing ? 'حفظ التعديل' : isIncome ? 'إضافة الدخل' : 'حفظ المصروف'}${numericAmount > 0 ? ` (${Math.round(numericAmount).toLocaleString('en-US')})` : ''}`}
            </button>
          </div>
        }
      >
        <form
          id="quick-expense-form"
          onSubmit={handleSubmit}
          className="flex flex-col gap-4 [&>*]:shrink-0"
        >
          {/* Expense vs Extra Income */}
          <FormSegmentedControl
            columns={2}
            value={txKind}
            onChange={(next) => {
              setTxKind(next);
              if (next === 'income') setIsImpulse(false);
            }}
            options={[
              { value: 'expense', label: 'مصروف' },
              { value: 'income', label: 'دخل إضافي' },
            ]}
          />

          {/* Smart 1-line input (expense create mode) */}
          {!isIncome && !editing && (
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
          )}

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

          {/* Income Title inline when adding extra income */}
          {isIncome && (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-text-secondary">مصدر الدخل</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: مشروع فريلانس، بونص، مكافأة"
                className="w-full min-h-11 rounded-xl border border-border-default bg-bg-surface px-3.5 text-base sm:text-sm text-text-primary focus:border-space-primary focus:outline-none"
              />
            </div>
          )}

          {/* Category Grid (Expense only) */}
          {!isIncome && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-text-secondary">التصنيف</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {allCategories.map((cat) => {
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
                      <CategoryIcon
                        categoryId={cat.id}
                        iconKey={cat.iconKey}
                        customCategories={customCategories}
                        className="size-3.5 shrink-0"
                      />
                      <span className="truncate">{cat.labelAr}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setCreatingCategory((prev) => !prev)}
                  className={cn(
                    'min-h-10 flex items-center justify-center gap-1.5 rounded-xl border border-dashed px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                    creatingCategory
                      ? 'border-space-border bg-space-soft text-space-text'
                      : 'border-border-strong bg-bg-subtle/40 text-text-secondary hover:border-space-border hover:text-text-primary'
                  )}
                >
                  <Plus className="size-3.5 shrink-0" />
                  <span>تصنيف جديد</span>
                </button>
              </div>

              {creatingCategory && (
                <div className="rounded-xl border border-border-default bg-bg-subtle/50 p-3 space-y-2.5">
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleAddCustomCategory();
                      }
                    }}
                    placeholder="اسم التصنيف، مثال: دروس أو صيانة"
                    className="w-full min-h-10 rounded-xl border border-border-default bg-bg-surface px-3 text-base sm:text-sm text-text-primary placeholder:text-text-muted focus:border-space-primary focus:outline-none"
                  />
                  <div className="grid grid-cols-6 gap-1.5">
                    {CUSTOM_CATEGORY_ICON_OPTIONS.map(({ key, label, Icon }) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setNewCatIcon(key)}
                        aria-label={label}
                        title={label}
                        className={cn(
                          'min-h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer',
                          newCatIcon === key
                            ? 'border-space-border bg-space-soft text-space-text'
                            : 'border-border-default bg-bg-surface text-text-secondary hover:bg-bg-subtle'
                        )}
                      >
                        <Icon className="size-4" strokeWidth={1.85} />
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCreatingCategory(false);
                        setNewCatName('');
                        setNewCatIcon('tag');
                      }}
                      className="min-h-8 rounded-lg px-3 text-xs font-semibold text-text-secondary hover:bg-bg-surface cursor-pointer"
                    >
                      إلغاء
                    </button>
                    <button
                      type="button"
                      disabled={savingCat || !newCatName.trim()}
                      onClick={() => void handleAddCustomCategory()}
                      className="min-h-8 rounded-lg bg-space-primary px-3 text-xs font-bold text-space-primary-fg hover:bg-space-primary-hover disabled:opacity-45 cursor-pointer"
                    >
                      {savingCat ? 'جارٍ الإضافة…' : 'إضافة'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Impulse Switch (Expense only) */}
          {!isIncome && (
            <FinanceSwitchRow
              icon={<Zap />}
              label="شراء اندفاعي / غير مخطط"
              description="يُحسب في كاشف التسريب الشهري"
              checked={isImpulse}
              onChange={setIsImpulse}
            />
          )}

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
                    placeholder={isIncome ? 'مثال: دفعة مشروع تصميم' : 'مثال: مشتريات من السوبرماركت'}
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

          {(hasPayment || focus.activeSection === 'payment') && (
            <FormFocusSection
              title="طريقة الدفع"
              icon={<CreditCard className="size-4" />}
              open={focus.isOpen('payment')}
              onOpen={() => focus.openSection('payment')}
              onDone={focus.closeSection}
              onClear={() => setPaymentMethod(null)}
              isEmptyOptional={!hasPayment}
              summary={
                paymentMethod ? (
                  <FormSummaryPill tone="primary">
                    {PAYMENT_METHOD_META[paymentMethod].labelAr}
                  </FormSummaryPill>
                ) : undefined
              }
            >
              <FormSegmentedControl
                columns={2}
                value={paymentMethod ?? 'cash'}
                onChange={(val) => setPaymentMethod(val)}
                options={PAYMENT_METHODS.map((pm) => ({
                  value: pm,
                  label: PAYMENT_METHOD_META[pm].labelAr,
                }))}
              />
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
                  <label className="block text-xs font-semibold text-text-secondary">
                    أو اختر تاريخاً محدداً
                  </label>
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
        description="لديك بيانات غير محفوظة في هذا النموذج."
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
