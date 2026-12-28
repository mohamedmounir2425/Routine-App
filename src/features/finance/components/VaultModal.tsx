import { useEffect, useState, type FormEvent } from 'react';
import { Link2, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import {
  FormFocusSection,
  FormSectionLauncher,
  FormSummaryPill,
  useFormFocusSection,
} from '../../../components/ui/form-primitives';
import { listLinkablePlansAndMilestones } from '../../../db/financeBridge';
import type { GoalPlan } from '../../../types';
import { cn } from '../../../lib/utils';
import type { FinanceVault } from '../financeModel';
import { upsertFinanceVault } from '../financeRepository';
import { FinanceSwitchRow, VAULT_ICON_OPTIONS } from './FinanceUI';

export interface VaultModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: FinanceVault | null;
  currency: string;
}

const LEGACY_EMOJI_TO_ID: Record<string, string> = {
  '🛡️': 'shield',
  '🚗': 'car',
  '💻': 'laptop',
  '🏠': 'home',
  '✈️': 'plane',
  '📱': 'phone',
  '🎓': 'grad',
  '💍': 'ring',
  '🩺': 'health',
  '💰': 'piggy',
};

function normalizeVaultIconId(raw?: string | null): string {
  if (!raw) return 'piggy';
  if (LEGACY_EMOJI_TO_ID[raw]) return LEGACY_EMOJI_TO_ID[raw];
  if (VAULT_ICON_OPTIONS.some((o) => o.id === raw)) return raw;
  return 'piggy';
}

export function VaultModal({ open, onOpenChange, editing, currency }: VaultModalProps) {
  const [title, setTitle] = useState('');
  const [icon, setIcon] = useState('piggy');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('0');
  const [monthlyTarget, setMonthlyTarget] = useState('');
  const [isEmergency, setIsEmergency] = useState(false);
  const [linkedPlanId, setLinkedPlanId] = useState<string | null>(null);
  const [plans, setPlans] = useState<GoalPlan[]>([]);
  const [saving, setSaving] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [initialSnapshot, setInitialSnapshot] = useState('');

  const focus = useFormFocusSection<'plan'>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void listLinkablePlansAndMilestones()
      .then(({ plans: loaded }) => {
        if (active) setPlans(loaded);
      })
      .catch(() => {});

    const init = editing
      ? {
          title: editing.title,
          icon: normalizeVaultIconId(editing.icon),
          targetAmount: String(editing.targetAmount),
          currentAmount: String(editing.currentAmount),
          monthlyTarget: String(editing.monthlyTarget),
          isEmergency: Boolean(editing.isEmergency),
          linkedPlanId: editing.linkedPlanId ?? null,
        }
      : {
          title: '',
          icon: 'piggy',
          targetAmount: '',
          currentAmount: '0',
          monthlyTarget: '',
          isEmergency: false,
          linkedPlanId: null,
        };
    setTitle(init.title);
    setIcon(init.icon);
    setTargetAmount(init.targetAmount);
    setCurrentAmount(init.currentAmount);
    setMonthlyTarget(init.monthlyTarget);
    setIsEmergency(init.isEmergency);
    setLinkedPlanId(init.linkedPlanId);
    setInitialSnapshot(JSON.stringify(init));
    setConfirmDiscardOpen(false);
    focus.closeSection();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing]);

  const isDirty =
    JSON.stringify({
      title,
      icon,
      targetAmount,
      currentAmount,
      monthlyTarget,
      isEmergency,
      linkedPlanId,
    }) !== initialSnapshot;

  const requestClose = () => {
    if (saving) return;
    if (isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    onOpenChange(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || Number(targetAmount) <= 0) {
      toast.error('أدخل اسم الحصالة والمبلغ المستهدف');
      return;
    }
    setSaving(true);
    try {
      await upsertFinanceVault({
        id: editing?.id,
        title: title.trim(),
        icon,
        targetAmount: Number(targetAmount) || 0,
        currentAmount: Number(currentAmount) || 0,
        monthlyTarget: Number(monthlyTarget) || 0,
        isEmergency,
        linkedPlanId,
      });
      toast.success(editing ? 'تم تحديث الحصالة' : 'تم إنشاء صندوق الادخار');
      onOpenChange(false);
    } catch (err) {
      toast.error('تعذر حفظ الحصالة');
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const linkedPlan = plans.find((p) => p.id === linkedPlanId);

  return (
    <>
      <ResponsiveOverlay
        open={open}
        onOpenChange={(next) => {
          if (!next) requestClose();
          else onOpenChange(true);
        }}
        kind="form"
        title={editing ? 'تعديل صندوق الادخار' : 'صندوق ادخار جديد'}
        description="تُحجز الحصة الشهرية تلقائياً بعيداً عن الصرف اليومي"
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
              form="vault-form"
              disabled={!title.trim() || Number(targetAmount) <= 0 || saving}
              className="col-span-2 min-h-11 rounded-xl bg-space-primary text-space-primary-fg text-sm font-bold hover:bg-space-primary-hover transition-colors disabled:opacity-45 cursor-pointer"
            >
              {saving ? 'جارٍ الحفظ…' : editing ? 'حفظ التعديلات' : 'إنشاء الصندوق'}
            </button>
          </div>
        }
      >
        <form id="vault-form" onSubmit={handleSubmit} className="flex flex-col gap-4 [&>*]:shrink-0">
          {/* Lucide Icon Picker */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-text-secondary">الأيقونة</div>
            <div className="grid grid-cols-5 gap-2">
              {VAULT_ICON_OPTIONS.map(({ id, label, Icon }) => {
                const active = icon === id;
                return (
                  <button
                    key={id}
                    type="button"
                    title={label}
                    aria-label={label}
                    onClick={() => setIcon(id)}
                    className={cn(
                      'min-h-10 rounded-xl border flex items-center justify-center cursor-pointer transition-colors',
                      active
                        ? 'border-space-border bg-space-soft text-space-text'
                        : 'border-border-default bg-bg-surface text-text-secondary hover:bg-bg-subtle'
                    )}
                  >
                    <Icon className="size-4" strokeWidth={1.85} />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-text-secondary">اسم الصندوق</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: صندوق الطوارئ أو شراء سيارة"
              className="w-full min-h-11 rounded-xl border border-border-default bg-bg-surface px-3.5 text-base sm:text-sm text-text-primary focus:border-space-primary focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-text-secondary">
                الهدف الكلي ({currency})
              </label>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-border-default bg-bg-surface px-3.5 text-base sm:text-sm font-bold tabular-nums text-text-primary focus:border-space-primary focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-text-secondary">
                الموجود حالياً ({currency})
              </label>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                value={currentAmount}
                onChange={(e) => setCurrentAmount(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-border-default bg-bg-surface px-3.5 text-base sm:text-sm font-bold tabular-nums text-text-primary focus:border-space-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-text-secondary">
              الحصة الشهرية ({currency})
            </label>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              value={monthlyTarget}
              onChange={(e) => setMonthlyTarget(e.target.value)}
              placeholder="0"
              className="w-full min-h-11 rounded-xl border border-border-default bg-bg-surface px-3.5 text-base sm:text-sm font-bold tabular-nums text-text-primary focus:border-space-primary focus:outline-none"
            />
          </div>

          <FinanceSwitchRow
            icon={<ShieldCheck />}
            label="صندوق طوارئ وأمان"
            description="يظهر بشارة طوارئ معزول عن الصرف اليومي"
            checked={isEmergency}
            onChange={setIsEmergency}
          />

          {/* Optional Link to Goal Plan */}
          {(linkedPlanId || focus.activeSection === 'plan') && (
            <FormFocusSection
              title="ربط بهدف في الخطط"
              icon={<Link2 className="size-4" />}
              open={focus.isOpen('plan')}
              onOpen={() => focus.openSection('plan')}
              onDone={focus.closeSection}
              onClear={() => setLinkedPlanId(null)}
              isEmptyOptional={!linkedPlanId}
              summary={
                linkedPlan ? (
                  <FormSummaryPill tone="primary">{linkedPlan.title}</FormSummaryPill>
                ) : undefined
              }
            >
              <div className="space-y-2">
                <p className="text-[11px] text-text-muted">
                  أي إيداع في هذا الصندوق يحدّث تقدم الهدف المالي في مساحة الخطط تلقائياً.
                </p>
                {plans.length === 0 ? (
                  <div className="text-xs text-text-muted py-3 text-center">
                    لا توجد أهداف في مساحة الخطط حالياً
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {plans.map((p) => {
                      const active = linkedPlanId === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setLinkedPlanId(active ? null : p.id)}
                          className={cn(
                            'min-h-10 rounded-xl border px-3 text-xs font-semibold text-start cursor-pointer transition-colors',
                            active
                              ? 'border-space-border bg-space-soft text-space-text'
                              : 'border-border-default bg-bg-surface text-text-secondary hover:bg-bg-subtle'
                          )}
                        >
                          {p.title}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </FormFocusSection>
          )}

          {!linkedPlanId && focus.activeSection !== 'plan' && (
            <FormSectionLauncher
              items={[
                {
                  key: 'plan',
                  label: 'ربط بهدف في الخطط',
                  icon: <Link2 className="size-3.5" />,
                  onClick: () => focus.openSection('plan'),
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
        description="لديك تغييرات غير محفوظة في هذا الصندوق."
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
