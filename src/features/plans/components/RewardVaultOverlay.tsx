import React, { useEffect, useState } from 'react';
import NumberFlow from '@number-flow/react';
import {
  Bicycle,
  BookOpenText,
  CheckCircle,
  Coffee,
  Gift,
  Keyboard,
  Lock,
  Sparkle,
} from '@phosphor-icons/react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import {
  addPlanReward,
  claimPlanReward,
  deletePlanReward,
  loadPlanRewards,
  type PlanRewardItem,
  type RewardIconKey,
} from '../../../db/planMetaStore';
import { blurActiveElement } from '../../../hooks/useVisualViewport';
import { celebrateCalmly } from '../../../utils/celebrate';
import { sounds } from '../../../utils/audio';
import { cn } from '../../../lib/utils';
import type { RewardPointsBreakdown } from '../planCockpitEngine';
import { WarmTrophyBadge } from './LottieOrFallback';

interface RewardVaultOverlayProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  breakdown: RewardPointsBreakdown;
  onVaultChanged?: () => void;
}

const REWARD_ICON_OPTIONS: Array<{ key: RewardIconKey; label: string }> = [
  { key: 'bike', label: 'عجلة' },
  { key: 'keyboard', label: 'كيبورد' },
  { key: 'outing', label: 'خروجة' },
  { key: 'coffee', label: 'قهوة' },
  { key: 'book', label: 'كتاب' },
  { key: 'gift', label: 'هدية' },
];

const RewardGlyph: React.FC<{ iconKey: RewardIconKey; className?: string }> = ({
  iconKey,
  className = 'size-5',
}) => {
  switch (iconKey) {
    case 'bike':
      return <Bicycle className={className} weight="duotone" />;
    case 'keyboard':
      return <Keyboard className={className} weight="duotone" />;
    case 'outing':
      return <Sparkle className={className} weight="duotone" />;
    case 'coffee':
      return <Coffee className={className} weight="duotone" />;
    case 'book':
      return <BookOpenText className={className} weight="duotone" />;
    case 'gift':
    default:
      return <Gift className={className} weight="duotone" />;
  }
};

export const RewardVaultOverlay: React.FC<RewardVaultOverlayProps> = ({
  open,
  onOpenChange,
  breakdown,
  onVaultChanged,
}) => {
  const [rewards, setRewards] = useState<PlanRewardItem[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftCost, setDraftCost] = useState('500');
  const [draftIcon, setDraftIcon] = useState<RewardIconKey>('gift');
  const [discardOpen, setDiscardOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setRewards(loadPlanRewards());
  }, [open]);

  const refreshRewards = () => {
    setRewards(loadPlanRewards());
    onVaultChanged?.();
  };

  const handleClaim = (reward: PlanRewardItem) => {
    if (breakdown.total < reward.costPoints || reward.claimedAt) return;
    const claimed = claimPlanReward(reward.id);
    if (!claimed) return;
    celebrateCalmly('goal');
    sounds.playVictoryFanfare();
    toast.success(`استحققتها! تم استلام مكافأة «${reward.title}»`);
    refreshRewards();
  };

  const handleDelete = (reward: PlanRewardItem) => {
    deletePlanReward(reward.id);
    toast(`تم حذف «${reward.title}» من الخزنة`);
    refreshRewards();
  };

  const isAddDirty = draftTitle.trim().length > 0;
  const closeAdd = () => {
    blurActiveElement();
    setDiscardOpen(false);
    setAddOpen(false);
    setDraftTitle('');
    setDraftCost('500');
    setDraftIcon('gift');
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = draftTitle.trim();
    const cost = Math.max(10, Math.round(Number(draftCost) || 0));
    if (!cleanTitle || cost < 10) {
      toast.error('اكتب اسم المكافأة وقيمة نقاط صحيحة (10 على الأقل)');
      return;
    }
    addPlanReward({ title: cleanTitle, costPoints: cost, iconKey: draftIcon });
    toast.success(`تمت إضافة «${cleanTitle}» إلى خزنة المكافآت`);
    refreshRewards();
    closeAdd();
  };

  const breakdownRows = [
    { label: 'المراحل المكتملة', value: breakdown.fromMilestones },
    { label: 'مهام الخطط', value: breakdown.fromTasks },
    { label: 'التعلم', value: breakdown.fromLearning },
    { label: 'دقائق التركيز', value: breakdown.fromFocusMinutes },
    { label: 'توثيق الإنجاز', value: breakdown.fromProofLogs },
  ];

  return (
    <>
      <ResponsiveOverlay
        open={open}
        onOpenChange={(next) => {
          if (!next) blurActiveElement();
          onOpenChange(next);
        }}
        kind="details"
        desktopClassName="max-w-2xl"
        title="خزنة المكافآت"
        description="نقاط مكتسبة من جلسات التركيز وإثبات الإنجاز الفعلي فقط"
        icon={
          <div className="size-10 rounded-xl bg-amber-500/12 flex items-center justify-center shrink-0">
            <WarmTrophyBadge className="size-6" />
          </div>
        }
        footer={
          <div className="flex items-center justify-between gap-2 w-full">
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="min-h-11 px-4 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="size-4" strokeWidth={1.75} />
              <span>مكافأة جديدة</span>
            </button>
            <button
              type="button"
              onClick={() => {
                blurActiveElement();
                onOpenChange(false);
              }}
              className="min-h-11 px-4 rounded-xl border border-border-default bg-bg-subtle text-text-primary text-xs font-bold cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        }
      >
        <div className="space-y-5 text-right font-['Tajawal']">
          {/* Hero Balance */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-border-subtle">
            <div className="flex items-baseline gap-2">
              <NumberFlow
                value={breakdown.total}
                locales="en-US"
                className="font-mono tabular-nums text-4xl sm:text-5xl font-black text-text-primary"
              />
              <span className="text-sm font-bold text-text-muted">نقطة متاحة</span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-text-muted font-mono tabular-nums">
              <span>المكتسب: {breakdown.earnedTotal.toLocaleString('en-US')}</span>
              {breakdown.claimedPoints > 0 && (
                <span>المستلم: {breakdown.claimedPoints.toLocaleString('en-US')}</span>
              )}
            </div>
          </div>

          {/* Rewards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {rewards.map((reward) => {
              const isClaimed = Boolean(reward.claimedAt);
              const isUnlocked = !isClaimed && breakdown.total >= reward.costPoints;
              const remaining = Math.max(0, reward.costPoints - breakdown.total);
              const pct = isClaimed
                ? 100
                : Math.min(100, Math.round((breakdown.total / Math.max(1, reward.costPoints)) * 100));

              return (
                <article
                  key={reward.id}
                  className={cn(
                    'rounded-2xl border bg-bg-surface p-4 flex flex-col justify-between gap-3 transition-colors',
                    isClaimed
                      ? 'border-border-subtle opacity-75'
                      : isUnlocked
                        ? 'border-space-primary'
                        : 'border-border-default'
                  )}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="size-10 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                        <RewardGlyph iconKey={reward.iconKey} className="size-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-text-primary truncate">
                          {reward.title}
                        </h3>
                        <span className="font-mono tabular-nums text-[11px] font-semibold text-text-muted">
                          {reward.costPoints.toLocaleString('en-US')} نقطة
                        </span>
                      </div>
                    </div>

                    {!isClaimed && (
                      <button
                        type="button"
                        aria-label={`حذف ${reward.title}`}
                        onClick={() => handleDelete(reward)}
                        className="size-8 rounded-lg text-text-muted hover:text-danger-text hover:bg-bg-subtle flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                      >
                        <Trash2 className="size-3.5" strokeWidth={1.75} />
                      </button>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="h-1.5 rounded-full bg-bg-subtle overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-500',
                          isClaimed
                            ? 'bg-emerald-500'
                            : isUnlocked
                              ? 'bg-space-primary'
                              : 'bg-amber-500/75'
                        )}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-medium text-text-muted">
                      {isClaimed ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold">
                          <CheckCircle className="size-3.5" weight="duotone" />
                          <span>تم الاستلام · {reward.claimedAt?.slice(0, 10)}</span>
                        </span>
                      ) : isUnlocked ? (
                        <span className="text-space-text font-bold">جاهزة للاستلام</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Lock className="size-3" weight="duotone" />
                          <span>متبقي {remaining.toLocaleString('en-US')} نقطة</span>
                        </span>
                      )}
                      <span className="font-mono tabular-nums">{pct}%</span>
                    </div>
                  </div>

                  {isUnlocked && (
                    <button
                      type="button"
                      onClick={() => handleClaim(reward)}
                      className="min-h-11 w-full rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black cursor-pointer transition-colors"
                    >
                      استحققتها — استلام المكافأة
                    </button>
                  )}
                </article>
              );
            })}
          </div>

          {/* Concise Earned Sources Breakdown */}
          <div className="border-t border-border-subtle pt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-text-muted">
            {breakdownRows.map((row) => (
              <span key={row.label} className="inline-flex items-center gap-1">
                <span>{row.label}:</span>
                <span className="font-mono tabular-nums font-bold text-text-secondary">
                  +{row.value.toLocaleString('en-US')}
                </span>
              </span>
            ))}
          </div>
        </div>
      </ResponsiveOverlay>

      {/* Add Reward Form Overlay */}
      <ResponsiveOverlay
        open={addOpen}
        onOpenChange={(next) => {
          if (!next) {
            if (isAddDirty) setDiscardOpen(true);
            else closeAdd();
          }
        }}
        kind="form"
        title="إضافة مكافأة جديدة"
        description="اختار هدف مادي أو لحظة لطيفة تكافئ بها نفسك عند الوصول للنقاط"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <button
              type="button"
              onClick={() => (isAddDirty ? setDiscardOpen(true) : closeAdd())}
              className="min-h-11 px-4 rounded-xl text-xs font-bold text-text-muted hover:text-text-primary hover:bg-bg-subtle cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              form="add-reward-form"
              className="min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black cursor-pointer"
            >
              حفظ المكافأة
            </button>
          </div>
        }
      >
        <form
          id="add-reward-form"
          onSubmit={handleAddSubmit}
          className="flex flex-col gap-4 [&>*]:shrink-0 text-right font-['Tajawal']"
        >
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-text-secondary">اسم المكافأة</label>
            <input
              type="text"
              autoFocus
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              placeholder="مثال: كتاب جديد، خروجة مع الأصدقاء..."
              required
              className="w-full min-h-11 px-4 rounded-xl bg-bg-subtle border border-border-default text-text-primary placeholder:text-text-muted text-sm focus:outline-none focus:border-space-primary"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold text-text-secondary">التكلفة بالنقاط</label>
            <div className="flex flex-wrap gap-1.5">
              {[100, 250, 500, 1000, 2500].map((preset) => {
                const active = String(preset) === draftCost;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDraftCost(String(preset))}
                    className={cn(
                      'min-h-8.5 rounded-full border px-3 text-xs font-mono font-bold tabular-nums cursor-pointer transition-colors',
                      active
                        ? 'border-space-border bg-space-soft text-space-text'
                        : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary'
                    )}
                  >
                    {preset.toLocaleString('en-US')}
                  </button>
                );
              })}
            </div>
            <input
              type="number"
              min={10}
              step={10}
              required
              value={draftCost}
              onChange={(e) => setDraftCost(e.target.value)}
              className="w-full min-h-11 px-4 rounded-xl bg-bg-subtle border border-border-default text-text-primary text-sm font-mono tabular-nums focus:outline-none focus:border-space-primary"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-text-secondary">الأيقونة</label>
            <div className="grid grid-cols-3 gap-2">
              {REWARD_ICON_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setDraftIcon(opt.key)}
                  className={cn(
                    'min-h-11 px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors',
                    draftIcon === opt.key
                      ? 'bg-space-soft border-space-border text-space-text'
                      : 'bg-bg-subtle border-border-default text-text-secondary hover:border-space-border'
                  )}
                >
                  <RewardGlyph iconKey={opt.key} className="size-4" />
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>
        </form>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={discardOpen}
        tone="warning"
        title="تجاهل المكافأة الجديدة؟"
        description="لديك بيانات لم تُحفظ بعد."
        confirmLabel="تجاهل"
        cancelLabel="متابعة"
        onConfirm={closeAdd}
        onCancel={() => setDiscardOpen(false)}
      />
    </>
  );
};
