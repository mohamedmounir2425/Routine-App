import { useEffect, useState, type FormEvent } from 'react';
import { Clock, PiggyBank, StickyNote, Trophy } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import {
  FormFocusSection,
  FormSectionLauncher,
  FormSegmentedControl,
  FormSummaryPill,
  useFormFocusSection,
} from '../../../components/ui/form-primitives';
import {
  listLinkablePlanRewards,
  listLinkablePlansAndMilestones,
} from '../../../db/financeBridge';
import type { PlanRewardItem } from '../../../db/planMetaStore';
import type { GoalPlan, PlanMilestone } from '../../../types';
import { cn } from '../../../lib/utils';
import {
  WISHLIST_PRIORITY_META,
  WISHLIST_TIER_META,
  type FinanceWishlistItem,
  type FinanceWishlistPriority,
  type FinanceWishlistTier,
} from '../financeModel';
import { upsertWishlistItem } from '../financeRepository';
import { FinanceSwitchRow, WishlistTierIcon } from './FinanceUI';

export interface WishlistModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: FinanceWishlistItem | null;
  currency: string;
}

const PRIORITIES: FinanceWishlistPriority[] = ['must', 'soon', 'later'];
const TIERS: FinanceWishlistTier[] = ['quick_reward', 'medium_goal', 'big_dream'];

export function WishlistModal({ open, onOpenChange, editing, currency }: WishlistModalProps) {
  const [title, setTitle] = useState('');
  const [estimatedPrice, setEstimatedPrice] = useState('');
  const [savedAmount, setSavedAmount] = useState('');
  const [priority, setPriority] = useState<FinanceWishlistPriority>('soon');
  const [tier, setTier] = useState<FinanceWishlistTier>('quick_reward');
  const [rewardTrigger, setRewardTrigger] = useState('');
  const [linkedPlanId, setLinkedPlanId] = useState<string | null>(null);
  const [linkedMilestoneId, setLinkedMilestoneId] = useState<string | null>(null);
  const [linkedRewardId, setLinkedRewardId] = useState<string | null>(null);
  const [plans, setPlans] = useState<GoalPlan[]>([]);
  const [milestones, setMilestones] = useState<PlanMilestone[]>([]);
  const [rewards, setRewards] = useState<PlanRewardItem[]>([]);
  const [useCoolingOff, setUseCoolingOff] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [initialSnapshot, setInitialSnapshot] = useState('');

  const focus = useFormFocusSection<'saved' | 'reward' | 'notes'>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void listLinkablePlansAndMilestones()
      .then(({ plans: p, milestones: m }) => {
        if (active) {
          setPlans(p);
          setMilestones(m);
        }
      })
      .catch(() => {});
    setRewards(listLinkablePlanRewards());

    const init = editing
      ? {
          title: editing.title,
          estimatedPrice: String(editing.estimatedPrice),
          savedAmount: editing.savedAmount ? String(editing.savedAmount) : '',
          priority: editing.priority,
          tier: editing.tier ?? 'quick_reward',
          rewardTrigger: editing.rewardTrigger ?? '',
          linkedPlanId: editing.linkedPlanId ?? null,
          linkedMilestoneId: editing.linkedMilestoneId ?? null,
          linkedRewardId: editing.linkedRewardId ?? null,
          useCoolingOff: editing.status === 'cooling',
          notes: editing.notes ?? '',
        }
      : {
          title: '',
          estimatedPrice: '',
          savedAmount: '',
          priority: 'soon' as FinanceWishlistPriority,
          tier: 'quick_reward' as FinanceWishlistTier,
          rewardTrigger: '',
          linkedPlanId: null,
          linkedMilestoneId: null,
          linkedRewardId: null,
          useCoolingOff: true,
          notes: '',
        };
    setTitle(init.title);
    setEstimatedPrice(init.estimatedPrice);
    setSavedAmount(init.savedAmount);
    setPriority(init.priority);
    setTier(init.tier);
    setRewardTrigger(init.rewardTrigger);
    setLinkedPlanId(init.linkedPlanId);
    setLinkedMilestoneId(init.linkedMilestoneId);
    setLinkedRewardId(init.linkedRewardId);
    setUseCoolingOff(init.useCoolingOff);
    setNotes(init.notes);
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
      estimatedPrice,
      savedAmount,
      priority,
      tier,
      rewardTrigger,
      linkedPlanId,
      linkedMilestoneId,
      linkedRewardId,
      useCoolingOff,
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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || Number(estimatedPrice) <= 0) {
      toast.error('أدخل اسم الهدف وسعره التقريبي');
      return;
    }
    setSaving(true);
    try {
      const coolingUntil = useCoolingOff
        ? editing?.status === 'cooling' && editing.coolingUntil
          ? editing.coolingUntil
          : new Date(Date.now() + 48 * 3600_000).toISOString()
        : null;

      await upsertWishlistItem({
        id: editing?.id,
        title: title.trim(),
        estimatedPrice: Number(estimatedPrice) || 0,
        savedAmount: Number(savedAmount) > 0 ? Number(savedAmount) : undefined,
        priority,
        tier,
        rewardTrigger: rewardTrigger.trim() || undefined,
        rewardUnlocked: editing?.rewardUnlocked ?? false,
        linkedPlanId,
        linkedMilestoneId,
        linkedRewardId,
        status: useCoolingOff
          ? 'cooling'
          : editing?.status === 'cooling'
            ? 'waiting'
            : (editing?.status ?? 'waiting'),
        coolingUntil,
        notes: notes.trim() || undefined,
      });
      toast.success(
        editing
          ? 'تم تحديث العنصر'
          : useCoolingOff
            ? 'تمت الإضافة مع فترة تفكير 48 ساعة'
            : 'تمت الإضافة لقائمة عايز أجيبه'
      );
      onOpenChange(false);
    } catch (err) {
      toast.error('تعذر حفظ العنصر');
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const hasSaved = Boolean(Number(savedAmount) > 0);
  const hasReward = Boolean(rewardTrigger.trim() || linkedMilestoneId || linkedRewardId);
  const hasNotes = Boolean(notes.trim());

  const launcherItems = [
    ...(!hasSaved && focus.activeSection !== 'saved'
      ? [
          {
            key: 'saved',
            label: 'مبلغ مدخر',
            icon: <PiggyBank className="size-3.5" />,
            onClick: () => focus.openSection('saved'),
          },
        ]
      : []),
    ...(!hasReward && focus.activeSection !== 'reward'
      ? [
          {
            key: 'reward',
            label: 'شرط مكافأة',
            icon: <Trophy className="size-3.5" />,
            onClick: () => focus.openSection('reward'),
          },
        ]
      : []),
    ...(!hasNotes && focus.activeSection !== 'notes'
      ? [
          {
            key: 'notes',
            label: 'ملاحظة',
            icon: <StickyNote className="size-3.5" />,
            onClick: () => focus.openSection('notes'),
          },
        ]
      : []),
  ];

  const planById = new Map(plans.map((p) => [p.id, p]));

  return (
    <>
      <ResponsiveOverlay
        open={open}
        onOpenChange={(next) => {
          if (!next) requestClose();
          else onOpenChange(true);
        }}
        kind="form"
        title={editing ? 'تعديل عنصر' : 'إضافة هدف شرائي'}
        description="أضفه هنا أولاً لتقييمه قبل الشراء"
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
              form="wishlist-form"
              disabled={!title.trim() || Number(estimatedPrice) <= 0 || saving}
              className="col-span-2 min-h-11 rounded-xl bg-space-primary text-space-primary-fg text-sm font-bold hover:bg-space-primary-hover transition-colors disabled:opacity-45 cursor-pointer"
            >
              {saving ? 'جارٍ الحفظ…' : editing ? 'حفظ التعديلات' : 'إضافة للقائمة'}
            </button>
          </div>
        }
      >
        <form
          id="wishlist-form"
          onSubmit={handleSubmit}
          className="flex flex-col gap-4 [&>*]:shrink-0"
        >
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-text-secondary">الاسم</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: كيبورد ميكانيكال، ترابيزة مكتب، عجلة"
              className="w-full min-h-11 rounded-xl border border-border-default bg-bg-surface px-3.5 text-base sm:text-sm text-text-primary focus:border-space-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-text-secondary">
              السعر التقريبي ({currency})
            </label>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              value={estimatedPrice}
              onChange={(e) => setEstimatedPrice(e.target.value)}
              placeholder="0"
              className="w-full min-h-11 rounded-xl border border-border-default bg-bg-surface px-3.5 text-base sm:text-sm font-bold tabular-nums text-text-primary focus:border-space-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-text-secondary">حجم الهدف</div>
            <FormSegmentedControl
              columns={3}
              value={tier}
              onChange={setTier}
              options={TIERS.map((t) => ({
                value: t,
                label: WISHLIST_TIER_META[t].labelAr,
                icon: <WishlistTierIcon tier={t} />,
              }))}
            />
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-text-secondary">الأولوية</div>
            <FormSegmentedControl
              columns={3}
              value={priority}
              onChange={setPriority}
              options={PRIORITIES.map((p) => ({
                value: p,
                label: WISHLIST_PRIORITY_META[p].labelAr,
              }))}
            />
          </div>

          <FinanceSwitchRow
            icon={<Clock />}
            label="فترة تفكير 48 ساعة قبل الشراء"
            description="تساعدك على تجنب الشراء الاندفاعي"
            checked={useCoolingOff}
            onChange={setUseCoolingOff}
          />

          {/* Progressive Optional Sub-Sheets */}
          {(hasSaved || focus.activeSection === 'saved') && (
            <FormFocusSection
              title="مبلغ مدخر حالياً"
              icon={<PiggyBank className="size-4" />}
              open={focus.isOpen('saved')}
              onOpen={() => focus.openSection('saved')}
              onDone={focus.closeSection}
              onClear={() => setSavedAmount('')}
              isEmptyOptional={!hasSaved}
              summary={
                <FormSummaryPill tone="primary">
                  {Math.round(Number(savedAmount)).toLocaleString('en-US')} {currency}
                </FormSummaryPill>
              }
            >
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-text-secondary">
                  المبلغ المدخر بالفعل ({currency})
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  value={savedAmount}
                  onChange={(e) => setSavedAmount(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-11 rounded-xl border border-border-default bg-bg-surface px-3.5 text-base sm:text-sm font-bold tabular-nums text-text-primary focus:border-space-primary focus:outline-none"
                />
              </div>
            </FormFocusSection>
          )}

          {(hasReward || focus.activeSection === 'reward') && (
            <FormFocusSection
              title="شرط مكافأة لإنجاز معين"
              icon={<Trophy className="size-4" />}
              open={focus.isOpen('reward')}
              onOpen={() => focus.openSection('reward')}
              onDone={focus.closeSection}
              onClear={() => {
                setRewardTrigger('');
                setLinkedPlanId(null);
                setLinkedMilestoneId(null);
                setLinkedRewardId(null);
              }}
              isEmptyOptional={!hasReward}
              summary={
                <FormSummaryPill tone="warning">
                  {rewardTrigger.trim() || 'مرتبط بالخطط'}
                </FormSummaryPill>
              }
            >
              <div className="space-y-3.5">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-text-secondary">
                    متى تستحق شراءه؟
                  </label>
                  <input
                    type="text"
                    value={rewardTrigger}
                    onChange={(e) => setRewardTrigger(e.target.value)}
                    placeholder="مثال: عند إنهاء كورس أو الالتزام بشهر رياضة"
                    className="w-full min-h-11 rounded-xl border border-border-default bg-bg-surface px-3.5 text-base sm:text-sm text-text-primary focus:border-space-primary focus:outline-none"
                  />
                </div>

                {milestones.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-text-muted">
                      أو اربطه بمرحلة في الخطط (تُفتح المكافأة تلقائياً عند إنجازها)
                    </div>
                    <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto">
                      {milestones.map((m) => {
                        const active = linkedMilestoneId === m.id;
                        const planTitle = planById.get(m.planId)?.title;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              if (active) {
                                setLinkedMilestoneId(null);
                                setLinkedPlanId(null);
                              } else {
                                setLinkedMilestoneId(m.id);
                                setLinkedPlanId(m.planId);
                                setLinkedRewardId(null);
                                if (!rewardTrigger.trim()) setRewardTrigger(m.title);
                              }
                            }}
                            className={cn(
                              'min-h-9 rounded-xl border px-3 py-1.5 text-xs text-start cursor-pointer transition-colors',
                              active
                                ? 'border-space-border bg-space-soft text-space-text font-semibold'
                                : 'border-border-default bg-bg-surface text-text-secondary hover:bg-bg-subtle'
                            )}
                          >
                            <span className="block truncate">{m.title}</span>
                            {planTitle && (
                              <span className="block text-[10px] opacity-70 truncate">
                                {planTitle}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {rewards.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-text-muted">
                      أو اربطه بمكافأة في خزنة الخطط
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {rewards.map((r) => {
                        const active = linkedRewardId === r.id;
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => {
                              if (active) {
                                setLinkedRewardId(null);
                              } else {
                                setLinkedRewardId(r.id);
                                setLinkedMilestoneId(null);
                                if (!rewardTrigger.trim()) setRewardTrigger(r.title);
                              }
                            }}
                            className={cn(
                              'min-h-8 rounded-full border px-3 text-[11px] font-semibold cursor-pointer transition-colors',
                              active
                                ? 'border-space-border bg-space-soft text-space-text'
                                : 'border-border-default bg-bg-surface text-text-secondary hover:bg-bg-subtle'
                            )}
                          >
                            {r.title}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </FormFocusSection>
          )}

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
                placeholder="الماركة أو سبب الحاجة…"
                className="w-full rounded-xl border border-border-default bg-bg-surface p-3 text-base sm:text-sm text-text-primary focus:border-space-primary focus:outline-none"
              />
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
        description="لديك بيانات غير محفوظة في هذا العنصر."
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
