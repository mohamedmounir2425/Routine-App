import { useEffect, useState, type FormEvent } from 'react';
import { StickyNote } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import {
  FormFocusSection,
  FormSectionLauncher,
  FormSummaryPill,
  useFormFocusSection,
} from '../../../components/ui/form-primitives';
import { cn } from '../../../lib/utils';
import {
  COMMITMENT_KIND_META,
  type FinanceCommitment,
  type FinanceCommitmentKind,
} from '../financeModel';
import { upsertFinanceCommitment } from '../financeRepository';
import { CommitmentKindIcon, FinanceSwitchRow, MoneyValue } from './FinanceUI';

export interface CommitmentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: FinanceCommitment | null;
  defaultKind?: FinanceCommitmentKind;
  currency: string;
}

const KINDS: FinanceCommitmentKind[] = ['bill', 'gameya', 'installment', 'allowance', 'subscription'];

export function CommitmentModal({
  open,
  onOpenChange,
  editing,
  defaultKind = 'bill',
  currency,
}: CommitmentModalProps) {
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<FinanceCommitmentKind>(defaultKind);
  const [amount, setAmount] = useState('');
  const [dueDay, setDueDay] = useState('1');
  const [isActive, setIsActive] = useState(true);
  const [remindInToday, setRemindInToday] = useState(true);
  const [totalMonths, setTotalMonths] = useState('10');
  const [paidMonthsCount, setPaidMonthsCount] = useState('0');
  const [myTurnMonth, setMyTurnMonth] = useState('');
  const [organizer, setOrganizer] = useState('');
  const [countsAsSavings, setCountsAsSavings] = useState(true);
  const [totalInstallments, setTotalInstallments] = useState('12');
  const [remainingMonths, setRemainingMonths] = useState('6');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [initialSnapshot, setInitialSnapshot] = useState('');

  const focus = useFormFocusSection<'notes'>(null);

  const serialize = (vals: Record<string, unknown>) => JSON.stringify(vals);

  useEffect(() => {
    if (!open) return;
    const init = editing
      ? {
          title: editing.title,
          kind: editing.kind,
          amount: String(editing.amount),
          dueDay: String(editing.dueDay),
          isActive: editing.isActive,
          remindInToday: editing.remindInToday !== false,
          totalMonths: String(editing.totalMonths ?? 10),
          paidMonthsCount: String(editing.paidMonthsCount ?? 0),
          myTurnMonth: editing.myTurnMonth ? String(editing.myTurnMonth) : '',
          organizer: editing.organizer ?? '',
          countsAsSavings: editing.countsAsSavings !== false,
          totalInstallments: String(editing.totalInstallments ?? 12),
          remainingMonths: String(editing.remainingMonths ?? 0),
          notes: editing.notes ?? '',
        }
      : {
          title: '',
          kind: defaultKind,
          amount: '',
          dueDay: '1',
          isActive: true,
          remindInToday: true,
          totalMonths: '10',
          paidMonthsCount: '0',
          myTurnMonth: '',
          organizer: '',
          countsAsSavings: true,
          totalInstallments: '12',
          remainingMonths: '6',
          notes: '',
        };
    setTitle(init.title);
    setKind(init.kind);
    setAmount(init.amount);
    setDueDay(init.dueDay);
    setIsActive(init.isActive);
    setRemindInToday(init.remindInToday);
    setTotalMonths(init.totalMonths);
    setPaidMonthsCount(init.paidMonthsCount);
    setMyTurnMonth(init.myTurnMonth);
    setOrganizer(init.organizer);
    setCountsAsSavings(init.countsAsSavings);
    setTotalInstallments(init.totalInstallments);
    setRemainingMonths(init.remainingMonths);
    setNotes(init.notes);
    setInitialSnapshot(serialize(init));
    setConfirmDiscardOpen(false);
    focus.closeSection();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing, defaultKind]);

  const isDirty =
    serialize({
      title,
      kind,
      amount,
      dueDay,
      isActive,
      remindInToday,
      totalMonths,
      paidMonthsCount,
      myTurnMonth,
      organizer,
      countsAsSavings,
      totalInstallments,
      remainingMonths,
      notes,
    }) !== initialSnapshot;

  const requestClose = () => {
    if (saving) return;
    if (isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    onOpenChange(false);
  };

  const numericAmount = Number(amount) || 0;
  const numericTotalMonths = Math.max(1, Number(totalMonths) || 1);
  const gameyaPayout = kind === 'gameya' ? numericAmount * numericTotalMonths : 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || numericAmount <= 0) {
      toast.error('أدخل اسم الالتزام وقيمته الشهرية');
      return;
    }
    setSaving(true);
    try {
      await upsertFinanceCommitment({
        id: editing?.id,
        title: title.trim(),
        kind,
        amount: numericAmount,
        dueDay: Math.max(1, Math.min(31, Number(dueDay) || 1)),
        isActive,
        remindInToday,
        paidCycles: editing?.paidCycles,
        totalMonths: kind === 'gameya' ? numericTotalMonths : undefined,
        paidMonthsCount: kind === 'gameya' ? Math.max(0, Number(paidMonthsCount) || 0) : undefined,
        myTurnMonth: kind === 'gameya' && Number(myTurnMonth) > 0 ? Number(myTurnMonth) : undefined,
        organizer: kind === 'gameya' && organizer.trim() ? organizer.trim() : undefined,
        countsAsSavings: kind === 'gameya' ? countsAsSavings : undefined,
        payoutAllocations: editing?.payoutAllocations,
        payoutReceived: editing?.payoutReceived,
        totalInstallments:
          kind === 'installment' ? Math.max(1, Number(totalInstallments) || 1) : undefined,
        remainingMonths:
          kind === 'installment' ? Math.max(0, Number(remainingMonths) || 0) : undefined,
        notes: notes.trim() || undefined,
      });
      toast.success(editing ? 'تم تحديث الالتزام' : 'تمت إضافة الالتزام');
      onOpenChange(false);
    } catch (err) {
      toast.error('تعذر حفظ الالتزام');
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const hasNotes = Boolean(notes.trim());

  return (
    <>
      <ResponsiveOverlay
        open={open}
        onOpenChange={(next) => {
          if (!next) requestClose();
          else onOpenChange(true);
        }}
        kind="form"
        title={editing ? 'تعديل التزام' : 'إضافة التزام أو جمعية'}
        description="يُحجز تلقائياً من الدخل الشهري قبل حساب المتاح للصرف"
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
              form="commitment-form"
              disabled={!title.trim() || numericAmount <= 0 || saving}
              className="col-span-2 min-h-11 rounded-xl bg-space-primary text-space-primary-fg text-sm font-bold hover:bg-space-primary-hover transition-colors disabled:opacity-45 cursor-pointer"
            >
              {saving ? 'جارٍ الحفظ…' : editing ? 'حفظ التعديلات' : 'إضافة الالتزام'}
            </button>
          </div>
        }
      >
        <form
          id="commitment-form"
          onSubmit={handleSubmit}
          className="flex flex-col gap-4 [&>*]:shrink-0"
        >
          {/* Kind Pills */}
          <div className="flex flex-wrap gap-1.5">
            {KINDS.map((k) => {
              const meta = COMMITMENT_KIND_META[k];
              const active = kind === k;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKind(k)}
                  className={cn(
                    'min-h-9 inline-flex items-center gap-1.5 rounded-full border px-3 text-xs font-semibold cursor-pointer transition-colors',
                    active
                      ? 'border-space-border bg-space-soft text-space-text'
                      : 'border-border-default bg-bg-surface text-text-secondary hover:bg-bg-subtle'
                  )}
                >
                  <CommitmentKindIcon kind={k} className="size-3.5" />
                  <span>{meta.labelAr}</span>
                </button>
              );
            })}
          </div>

          {/* Title */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-text-secondary">الاسم</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                kind === 'gameya'
                  ? 'مثال: جمعية الشغل'
                  : kind === 'installment'
                    ? 'مثال: قسط الموبايل'
                    : 'مثال: فاتورة الكهرباء'
              }
              className="w-full min-h-11 rounded-xl border border-border-default bg-bg-surface px-3.5 text-base sm:text-sm text-text-primary focus:border-space-primary focus:outline-none"
            />
          </div>

          {/* Amount + Due Day */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-text-secondary">
                المبلغ الشهري ({currency})
              </label>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
                className="w-full min-h-11 rounded-xl border border-border-default bg-bg-surface px-3.5 text-base sm:text-sm font-bold tabular-nums text-text-primary focus:border-space-primary focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-text-secondary">يوم الاستحقاق</label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={31}
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-border-default bg-bg-surface px-3.5 text-base sm:text-sm font-bold tabular-nums text-text-primary focus:border-space-primary focus:outline-none"
              />
            </div>
          </div>

          {/* Gameya Fields (Neutral Inset) */}
          {kind === 'gameya' && (
            <div className="rounded-2xl border border-border-default bg-bg-subtle/50 p-3.5 space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-text-secondary">
                    عدد الشهور
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={totalMonths}
                    onChange={(e) => setTotalMonths(e.target.value)}
                    className="w-full min-h-10 rounded-xl border border-border-default bg-bg-surface px-2.5 text-base sm:text-sm font-bold tabular-nums text-text-primary focus:border-space-primary focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-text-secondary">
                    دفعت كام
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={paidMonthsCount}
                    onChange={(e) => setPaidMonthsCount(e.target.value)}
                    className="w-full min-h-10 rounded-xl border border-border-default bg-bg-surface px-2.5 text-base sm:text-sm font-bold tabular-nums text-text-primary focus:border-space-primary focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-text-secondary">
                    دورك الشهر
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={myTurnMonth}
                    onChange={(e) => setMyTurnMonth(e.target.value)}
                    placeholder="7"
                    className="w-full min-h-10 rounded-xl border border-border-default bg-bg-surface px-2.5 text-base sm:text-sm font-bold tabular-nums text-text-primary focus:border-space-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-text-secondary">
                  المنظّم (اختياري)
                </label>
                <input
                  type="text"
                  value={organizer}
                  onChange={(e) => setOrganizer(e.target.value)}
                  placeholder="مثال: أحمد - الشركة"
                  className="w-full min-h-10 rounded-xl border border-border-default bg-bg-surface px-3 text-base sm:text-sm text-text-primary focus:border-space-primary focus:outline-none"
                />
              </div>

              {gameyaPayout > 0 && (
                <div className="rounded-xl bg-bg-surface border border-border-subtle px-3 py-2 text-xs flex items-center justify-between">
                  <span className="text-text-muted">إجمالي قبض الجمعية</span>
                  <MoneyValue amount={gameyaPayout} currency={currency} size="sm" tone="accent" />
                </div>
              )}

              <FinanceSwitchRow
                label="تُحسب ضمن ادخاري الشهري الفعلي"
                description="ادخار إجباري يُضاف لنسبة ادخارك"
                checked={countsAsSavings}
                onChange={setCountsAsSavings}
                className="bg-bg-surface"
              />
            </div>
          )}

          {/* Installment Fields (Neutral Inset) */}
          {kind === 'installment' && (
            <div className="rounded-2xl border border-border-default bg-bg-subtle/50 p-3.5 grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-text-secondary">
                  إجمالي الأقساط
                </label>
                <input
                  type="number"
                  min={1}
                  value={totalInstallments}
                  onChange={(e) => setTotalInstallments(e.target.value)}
                  className="w-full min-h-10 rounded-xl border border-border-default bg-bg-surface px-3 text-base sm:text-sm font-bold tabular-nums text-text-primary focus:border-space-primary focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-text-secondary">
                  الأقساط المتبقية
                </label>
                <input
                  type="number"
                  min={0}
                  value={remainingMonths}
                  onChange={(e) => setRemainingMonths(e.target.value)}
                  className="w-full min-h-10 rounded-xl border border-border-default bg-bg-surface px-3 text-base sm:text-sm font-bold tabular-nums text-text-primary focus:border-space-primary focus:outline-none"
                />
              </div>
            </div>
          )}

          <FinanceSwitchRow
            label="مفعّل ويُخصم تلقائياً كل شهر"
            checked={isActive}
            onChange={setIsActive}
          />

          <FinanceSwitchRow
            label="تذكير في صفحة اليوم عند اقتراب الموعد"
            description="يظهر قبل الاستحقاق بـ 3 أيام لتسجيل السداد مباشرة"
            checked={remindInToday}
            onChange={setRemindInToday}
          />

          {/* Progressive Optional Notes */}
          {(hasNotes || focus.activeSection === 'notes') && (
            <FormFocusSection
              title="ملاحظة"
              icon={<StickyNote className="size-4" />}
              open={focus.isOpen('notes')}
              onOpen={() => focus.openSection('notes')}
              onDone={focus.closeSection}
              onClear={() => setNotes('')}
              isEmptyOptional={!hasNotes}
              summary={<FormSummaryPill tone="neutral">{notes.trim()}</FormSummaryPill>}
            >
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="أي تفاصيل إضافية…"
                className="w-full rounded-xl border border-border-default bg-bg-surface p-3 text-base sm:text-sm text-text-primary focus:border-space-primary focus:outline-none"
              />
            </FormFocusSection>
          )}

          {!hasNotes && focus.activeSection !== 'notes' && (
            <FormSectionLauncher
              items={[
                {
                  key: 'notes',
                  label: 'إضافة ملاحظة',
                  icon: <StickyNote className="size-3.5" />,
                  onClick: () => focus.openSection('notes'),
                },
              ]}
            />
          )}
        </form>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={confirmDiscardOpen}
        onCancel={() => setConfirmDiscardOpen(false)}
        tone="warning"
        title="تجاهل التعديلات؟"
        description="لديك تغييرات غير محفوظة في هذا الالتزام."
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
