import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { liveQuery } from 'dexie';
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
import {
  ArrowLeft,
  Check,
  Link2,
  Plus,
  ShoppingBag,
  Target,
  Trash2,
  Trophy,
  Unlock,
} from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../../../db/database';
import {
  createQuickWishlistItemForPlans,
  linkWishlistItemToPlanOrReward,
  listWishlistItemsForRewards,
  type FinanceWishlistItem,
} from '../../../db/financeBridge';
import {
  PLAN_META_CHANGED_EVENT,
  addPlanReward,
  claimPlanReward,
  deletePlanReward,
  getTotalClaimedRewardPoints,
  loadPlanProofLogs,
  loadPlanRewards,
  type PlanRewardItem,
  type RewardIconKey,
} from '../../../db/planMetaStore';
import type { GoalPlan, PlanMilestone } from '../../../types';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { FormSelectPicker } from '../../../components/ui/form-primitives';
import { blurActiveElement } from '../../../hooks/useVisualViewport';
import { celebrateCalmly } from '../../../utils/celebrate';
import { sounds } from '../../../utils/audio';
import { cn } from '../../../lib/utils';
import { computeRewardPoints, type RewardPointsBreakdown } from '../planCockpitEngine';
import { mergeCheckinsIntoProofLogs } from '../planSpaceMeta';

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

const EMPTY_BREAKDOWN: RewardPointsBreakdown = {
  earnedTotal: 0,
  claimedPoints: 0,
  total: 0,
  fromMilestones: 0,
  fromTasks: 0,
  fromLearning: 0,
  fromFocusMinutes: 0,
  fromProofLogs: 0,
};

export const PlansRewardsView: React.FC = () => {
  const navigate = useNavigate();
  const [metaVersion, setMetaVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [breakdown, setBreakdown] = useState<RewardPointsBreakdown>(EMPTY_BREAKDOWN);
  const [rewards, setRewards] = useState<PlanRewardItem[]>(() => loadPlanRewards());
  const [wishlist, setWishlist] = useState<FinanceWishlistItem[]>([]);
  const [plans, setPlans] = useState<GoalPlan[]>([]);
  const [milestones, setMilestones] = useState<PlanMilestone[]>([]);
  const [showBought, setShowBought] = useState(false);

  // Add Point Reward Overlay
  const [addRewardOpen, setAddRewardOpen] = useState(false);
  const [draftRewardTitle, setDraftRewardTitle] = useState('');
  const [draftRewardCost, setDraftRewardCost] = useState('500');
  const [draftRewardIcon, setDraftRewardIcon] = useState<RewardIconKey>('gift');

  // Add Finance Wishlist Item Overlay
  const [addWishOpen, setAddWishOpen] = useState(false);
  const [wishTitle, setWishTitle] = useState('');
  const [wishPrice, setWishPrice] = useState('');
  const [wishPlanId, setWishPlanId] = useState('');
  const [wishRewardId, setWishRewardId] = useState('');
  const [wishTrigger, setWishTrigger] = useState('');

  // Link Existing Wishlist Item Overlay
  const [linkingWish, setLinkingWish] = useState<FinanceWishlistItem | null>(null);
  const [linkPlanId, setLinkPlanId] = useState('');
  const [linkMsId, setLinkMsId] = useState('');
  const [linkRewardId, setLinkRewardId] = useState('');
  const [linkTrigger, setLinkTrigger] = useState('');

  // Delete Reward Confirm
  const [deleteRewardTarget, setDeleteRewardTarget] = useState<PlanRewardItem | null>(null);

  useEffect(() => {
    const sub = liveQuery(async () => {
      const [allPlans, allMilestones, allTasks, allLearningLogs, allCheckins, wishItems] =
        await Promise.all([
          db.plans.toArray(),
          db.planMilestones.toArray(),
          db.tasks.toArray(),
          db.learningLogs.toArray(),
          db.goalCheckins.toArray(),
          listWishlistItemsForRewards(),
        ]);

      const proofLogs = mergeCheckinsIntoProofLogs(allCheckins, loadPlanProofLogs());
      const points = computeRewardPoints({
        milestones: allMilestones,
        tasks: allTasks,
        learningLogs: allLearningLogs,
        proofLogs,
        claimedPoints: getTotalClaimedRewardPoints(),
      });

      return { allPlans, allMilestones, wishItems, points };
    }).subscribe({
      next: ({ allPlans, allMilestones, wishItems, points }) => {
        setPlans(allPlans);
        setMilestones(allMilestones);
        setWishlist(wishItems);
        setBreakdown(points);
        setRewards(loadPlanRewards());
        setLoading(false);
      },
      error: (err) => {
        console.error('Failed to load rewards vault:', err);
        setLoading(false);
      },
    });
    return () => sub.unsubscribe();
  }, [metaVersion]);

  useEffect(() => {
    const onMeta = () => setMetaVersion((v) => v + 1);
    window.addEventListener(PLAN_META_CHANGED_EVENT, onMeta);
    return () => window.removeEventListener(PLAN_META_CHANGED_EVENT, onMeta);
  }, []);

  const planById = useMemo(() => new Map(plans.map((p) => [p.id, p])), [plans]);
  const milestoneById = useMemo(() => new Map(milestones.map((m) => [m.id, m])), [milestones]);
  const rewardById = useMemo(() => new Map(rewards.map((r) => [r.id, r])), [rewards]);

  const visibleWishlist = useMemo(
    () => wishlist.filter((w) => showBought || w.status !== 'bought'),
    [wishlist, showBought]
  );
  const boughtCount = useMemo(
    () => wishlist.filter((w) => w.status === 'bought').length,
    [wishlist]
  );

  const linkMilestoneOptions = useMemo(() => {
    if (!linkPlanId) return [];
    return milestones
      .filter((m) => m.planId === linkPlanId)
      .sort((a, b) => a.order - b.order)
      .map((m) => ({ value: m.id, label: m.title }));
  }, [milestones, linkPlanId]);

  const handleClaimReward = (reward: PlanRewardItem) => {
    if (breakdown.total < reward.costPoints || reward.claimedAt) return;
    const claimed = claimPlanReward(reward.id);
    if (!claimed) return;
    celebrateCalmly('goal');
    sounds.playVictoryFanfare();
    toast.success(`مبارك! استلمت مكافأة «${reward.title}» وتفتحت أي أمنية مرتبطة بها`);
    setMetaVersion((v) => v + 1);
  };

  const handleDeleteRewardConfirmed = () => {
    if (!deleteRewardTarget) return;
    deletePlanReward(deleteRewardTarget.id);
    toast(`تم حذف «${deleteRewardTarget.title}»`);
    setDeleteRewardTarget(null);
    setMetaVersion((v) => v + 1);
  };

  const handleCreateReward = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draftRewardTitle.trim();
    const cost = Math.max(10, Math.round(Number(draftRewardCost) || 0));
    if (!clean) return;
    addPlanReward({ title: clean, costPoints: cost, iconKey: draftRewardIcon });
    toast.success(`تمت إضافة مكافأة «${clean}»`);
    blurActiveElement();
    setAddRewardOpen(false);
    setDraftRewardTitle('');
    setDraftRewardCost('500');
    setDraftRewardIcon('gift');
    setMetaVersion((v) => v + 1);
  };

  const handleCreateWishlist = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = wishTitle.trim();
    if (!clean) return;
    await createQuickWishlistItemForPlans({
      title: clean,
      estimatedPrice: Number(wishPrice) || 0,
      linkedPlanId: wishPlanId || null,
      linkedRewardId: wishRewardId || null,
      rewardTrigger: wishTrigger.trim() || undefined,
    });
    toast.success(`أُضيفت «${clean}» لقائمة أمنيات الماليات وربطت بالخزنة`);
    blurActiveElement();
    setAddWishOpen(false);
    setWishTitle('');
    setWishPrice('');
    setWishPlanId('');
    setWishRewardId('');
    setWishTrigger('');
    setMetaVersion((v) => v + 1);
  };

  const openLinkOverlay = (item: FinanceWishlistItem) => {
    setLinkingWish(item);
    setLinkPlanId(item.linkedPlanId || '');
    setLinkMsId(item.linkedMilestoneId || '');
    setLinkRewardId(item.linkedRewardId || '');
    setLinkTrigger(item.rewardTrigger || '');
  };

  const handleSaveLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkingWish) return;
    await linkWishlistItemToPlanOrReward({
      itemId: linkingWish.id,
      linkedPlanId: linkPlanId || null,
      linkedMilestoneId: linkMsId || null,
      linkedRewardId: linkRewardId || null,
      rewardTrigger: linkTrigger.trim() || undefined,
    });
    toast.success(`تم تحديث ربط «${linkingWish.title}»`);
    blurActiveElement();
    setLinkingWish(null);
    setMetaVersion((v) => v + 1);
  };

  const handleToggleWishlistUnlocked = async (item: FinanceWishlistItem) => {
    const nextUnlocked = !item.rewardUnlocked;
    await linkWishlistItemToPlanOrReward({
      itemId: item.id,
      rewardUnlocked: nextUnlocked,
    });
    if (nextUnlocked) {
      celebrateCalmly('goal');
      sounds.playGoChime();
      toast.success(`استحققتها! «${item.title}» مفتوحة الآن`);
    } else {
      toast(`أُعيدت «${item.title}» إلى حالة الانتظار`);
    }
    setMetaVersion((v) => v + 1);
  };

  const breakdownRows = [
    { label: 'المراحل', value: breakdown.fromMilestones },
    { label: 'المهام', value: breakdown.fromTasks },
    { label: 'التعلم', value: breakdown.fromLearning },
    { label: 'التركيز', value: breakdown.fromFocusMinutes },
    { label: 'التوثيق', value: breakdown.fromProofLogs },
  ];

  return (
    <div dir="rtl" className="w-full space-y-6 pb-20 text-right font-['Tajawal']">
      {/* Hero Points Balance */}
      <section className="rounded-3xl border border-[var(--pl-border)] bg-[var(--pl-bg-surface)] p-5 sm:p-7 shadow-[var(--pl-shadow-card)] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="size-14 rounded-2xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Trophy className="size-7" strokeWidth={1.85} />
            </div>
            <div>
              <div className="flex items-baseline gap-2">
                <NumberFlow
                  value={breakdown.total}
                  locales="en-US"
                  className="font-mono tabular-nums text-4xl sm:text-5xl font-black text-[var(--pl-text-primary)] leading-none"
                />
                <span className="text-sm font-bold text-[var(--pl-text-muted)]">نقطة متاحة</span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-[var(--pl-text-muted)] font-mono tabular-nums">
                <span>المكتسب: {breakdown.earnedTotal.toLocaleString('en-US')}</span>
                {breakdown.claimedPoints > 0 && (
                  <span>المستلم: {breakdown.claimedPoints.toLocaleString('en-US')}</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAddWishOpen(true)}
              className="min-h-10 px-4 rounded-xl border border-[var(--pl-border)] bg-[var(--pl-bg-subtle)] hover:border-amber-500/40 text-xs font-black text-[var(--pl-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ShoppingBag className="size-4 text-amber-500" />
              <span>أمنية من الماليات</span>
            </button>
            <button
              type="button"
              onClick={() => setAddRewardOpen(true)}
              className="min-h-10 px-4 rounded-xl bg-[var(--pl-accent)] hover:bg-[var(--pl-accent-hover)] text-[var(--pl-accent-fg)] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="size-4" />
              <span>مكافأة نقاط</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[var(--pl-border)] pt-3.5 text-xs text-[var(--pl-text-muted)]">
          {breakdownRows.map((row) => (
            <span key={row.label} className="inline-flex items-center gap-1.5">
              <span>{row.label}:</span>
              <span className="font-mono tabular-nums font-black text-[var(--pl-text-primary)]">
                +{row.value.toLocaleString('en-US')}
              </span>
            </span>
          ))}
        </div>
      </section>

      {/* Section 1: Finance Wishlist Rewards */}
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShoppingBag className="size-4.5 text-amber-500" />
            <h2 className="text-base font-black text-[var(--pl-text-primary)] m-0">
              أمنيات الماليات المرتبطة بأهدافك
            </h2>
            <span className="font-mono tabular-nums text-xs font-bold text-[var(--pl-text-muted)]">
              ({visibleWishlist.length})
            </span>
          </div>

          {boughtCount > 0 && (
            <button
              type="button"
              onClick={() => setShowBought((v) => !v)}
              className="text-xs font-bold text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)] cursor-pointer"
            >
              {showBought ? 'إخفاء المشتراة' : `إظهار المشتراة (${boughtCount})`}
            </button>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="h-36 rounded-2xl bg-bg-subtle animate-pulse" />
            <div className="h-36 rounded-2xl bg-bg-subtle animate-pulse" />
          </div>
        ) : visibleWishlist.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--pl-border-strong)] bg-[var(--pl-bg-surface)] p-8 text-center space-y-2.5">
            <p className="text-sm font-bold text-[var(--pl-text-primary)] m-0">
              لا توجد أمنيات مرتبطة حالياً
            </p>
            <p className="text-xs text-[var(--pl-text-muted)] m-0 max-w-md mx-auto">
              أضف حاجة نفسك تجيبها واربطها بهدف أو برصيد نقاط — تتفتح تلقائياً أول ما تنجز الشرط.
            </p>
            <button
              type="button"
              onClick={() => setAddWishOpen(true)}
              className="min-h-10 px-4 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="size-4" />
              <span>إضافة أمنية</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleWishlist.map((item) => {
              const linkedPlan = item.linkedPlanId ? planById.get(item.linkedPlanId) : undefined;
              const linkedMs = item.linkedMilestoneId
                ? milestoneById.get(item.linkedMilestoneId)
                : undefined;
              const linkedRw = item.linkedRewardId ? rewardById.get(item.linkedRewardId) : undefined;
              const unlocked = Boolean(item.rewardUnlocked);
              const ptsPct = linkedRw
                ? Math.min(100, Math.round((breakdown.total / Math.max(1, linkedRw.costPoints)) * 100))
                : 0;

              return (
                <article
                  key={item.id}
                  className={cn(
                    'rounded-2xl border bg-[var(--pl-bg-surface)] p-4 sm:p-5 shadow-[var(--pl-shadow-card)] flex flex-col justify-between gap-3.5',
                    unlocked ? 'border-emerald-500/45' : 'border-[var(--pl-border)]'
                  )}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 space-y-1">
                      <h3 className="text-sm font-black text-[var(--pl-text-primary)] m-0">
                        {item.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                        {item.estimatedPrice > 0 && (
                          <span className="font-mono tabular-nums text-[var(--pl-text-secondary)]">
                            {Math.round(item.estimatedPrice).toLocaleString('en-US')} ج.م
                          </span>
                        )}
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px]',
                            item.status === 'bought'
                              ? 'bg-[var(--pl-bg-subtle)] text-[var(--pl-text-muted)]'
                              : unlocked
                                ? 'bg-emerald-500/14 text-emerald-700 dark:text-emerald-300'
                                : 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                          )}
                        >
                          {item.status === 'bought' ? (
                            <span>تم الشراء</span>
                          ) : unlocked ? (
                            <>
                              <Unlock className="size-3" />
                              <span>مفتوحة ومستحقة</span>
                            </>
                          ) : (
                            <>
                              <Lock className="size-3" weight="duotone" />
                              <span>بانتظار الإنجاز</span>
                            </>
                          )}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openLinkOverlay(item)}
                      aria-label={`ربط ${item.title}`}
                      className="min-h-8.5 px-2.5 rounded-lg border border-[var(--pl-border)] bg-[var(--pl-bg-subtle)] hover:border-[var(--pl-accent-border)] text-[11px] font-bold text-[var(--pl-text-secondary)] hover:text-[var(--pl-accent)] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Link2 className="size-3.5" />
                      <span>ربط</span>
                    </button>
                  </div>

                  {(linkedPlan || linkedMs || linkedRw || item.rewardTrigger) && (
                    <div className="space-y-2 rounded-xl bg-[var(--pl-bg-subtle)]/60 p-3">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                        {linkedPlan && (
                          <button
                            type="button"
                            onClick={() => navigate(`/plans/roadmap/${linkedPlan.id}`)}
                            className="inline-flex items-center gap-1 rounded-md bg-[var(--pl-accent-soft)] text-[var(--pl-accent)] px-2 py-0.5 cursor-pointer hover:opacity-80"
                          >
                            <Target className="size-3" />
                            <span>{linkedPlan.title}</span>
                            <ArrowLeft className="size-3" />
                          </button>
                        )}
                        {linkedMs && (
                          <span className="rounded-md bg-[var(--pl-bg-surface)] border border-[var(--pl-border)] px-2 py-0.5 text-[var(--pl-text-secondary)]">
                            محطة: {linkedMs.title}
                          </span>
                        )}
                      </div>

                      {linkedRw && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-bold text-[var(--pl-text-secondary)]">
                              شرط النقاط: {linkedRw.title}
                            </span>
                            <span className="font-mono tabular-nums font-bold text-[var(--pl-text-primary)]">
                              {breakdown.total.toLocaleString('en-US')} / {linkedRw.costPoints.toLocaleString('en-US')}
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[var(--pl-bg-surface)] overflow-hidden">
                            <div
                              className={cn('h-full rounded-full transition-all duration-300', ptsPct >= 100 ? 'bg-emerald-500' : 'bg-amber-500')}
                              style={{ width: `${ptsPct}%` }}
                            />
                          </div>
                        </div>
                      )}

                      {item.rewardTrigger && (
                        <p className="text-[11px] text-[var(--pl-text-muted)] m-0">
                          {item.rewardTrigger}
                        </p>
                      )}
                    </div>
                  )}

                  {item.status !== 'bought' && (
                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => void handleToggleWishlistUnlocked(item)}
                        className={cn(
                          'min-h-9 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                          unlocked
                            ? 'border border-[var(--pl-border)] bg-[var(--pl-bg-subtle)] text-[var(--pl-text-secondary)]'
                            : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                        )}
                      >
                        <Check className="size-3.5" />
                        <span>{unlocked ? 'إعادة للقفل' : 'تأكيد الاستحقاق'}</span>
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Point Rewards */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="size-4.5 text-[var(--pl-accent)]" />
            <h2 className="text-base font-black text-[var(--pl-text-primary)] m-0">
              مكافآت النقاط
            </h2>
            <span className="font-mono tabular-nums text-xs font-bold text-[var(--pl-text-muted)]">
              ({rewards.length})
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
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
                  'rounded-2xl border bg-[var(--pl-bg-surface)] p-4 shadow-[var(--pl-shadow-card)] flex flex-col justify-between gap-3.5',
                  isClaimed
                    ? 'border-[var(--pl-border)] opacity-75'
                    : isUnlocked
                      ? 'border-[var(--pl-accent)]'
                      : 'border-[var(--pl-border)]'
                )}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="size-10 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                      <RewardGlyph iconKey={reward.iconKey} className="size-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-black text-[var(--pl-text-primary)] truncate m-0">
                        {reward.title}
                      </h3>
                      <span className="font-mono tabular-nums text-[11px] font-bold text-[var(--pl-text-muted)]">
                        {reward.costPoints.toLocaleString('en-US')} نقطة
                      </span>
                    </div>
                  </div>

                  {!isClaimed && (
                    <button
                      type="button"
                      aria-label={`حذف ${reward.title}`}
                      onClick={() => setDeleteRewardTarget(reward)}
                      className="size-8 rounded-lg text-[var(--pl-text-muted)] hover:text-danger-text hover:bg-danger-soft flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="h-1.5 rounded-full bg-[var(--pl-bg-subtle)] overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-500',
                        isClaimed ? 'bg-emerald-500' : isUnlocked ? 'bg-[var(--pl-accent)]' : 'bg-amber-500/80'
                      )}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-bold text-[var(--pl-text-muted)]">
                    {isClaimed ? (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle className="size-3.5" weight="duotone" />
                        <span>تم الاستلام</span>
                      </span>
                    ) : isUnlocked ? (
                      <span className="text-[var(--pl-accent)]">جاهزة للاستلام!</span>
                    ) : (
                      <span className="font-mono tabular-nums">متبقي {remaining.toLocaleString('en-US')} ن</span>
                    )}
                    <span className="font-mono tabular-nums">{pct}%</span>
                  </div>
                </div>

                {isUnlocked && (
                  <button
                    type="button"
                    onClick={() => handleClaimReward(reward)}
                    className="min-h-10 w-full rounded-xl bg-[var(--pl-accent)] hover:bg-[var(--pl-accent-hover)] text-[var(--pl-accent-fg)] text-xs font-black cursor-pointer transition-colors"
                  >
                    استحققتها — استلام المكافأة
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* Add Point Reward Modal */}
      <ResponsiveOverlay
        open={addRewardOpen}
        onOpenChange={setAddRewardOpen}
        kind="form"
        title="إضافة مكافأة نقاط"
        footer={
          <div className="flex justify-end gap-2 w-full">
            <button
              type="button"
              onClick={() => setAddRewardOpen(false)}
              className="min-h-11 px-4 rounded-xl text-xs font-bold text-text-muted cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              form="rewards-add-point-form"
              className="min-h-11 px-5 rounded-xl bg-space-primary text-space-primary-fg text-xs font-black cursor-pointer"
            >
              حفظ المكافأة
            </button>
          </div>
        }
      >
        <form id="rewards-add-point-form" onSubmit={handleCreateReward} className="space-y-4 font-['Tajawal']">
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">اسم المكافأة</label>
            <input
              type="text"
              autoFocus
              required
              value={draftRewardTitle}
              onChange={(e) => setDraftRewardTitle(e.target.value)}
              placeholder="مثال: يوم راحة كامل، كتاب جديد…"
              className="w-full min-h-11 px-3.5 rounded-xl bg-bg-subtle border border-border-default text-sm text-text-primary focus:outline-none focus:border-space-primary"
            />
          </div>
          <div className="space-y-2">
            <label className="block text-xs font-bold text-text-secondary">التكلفة بالنقاط</label>
            <div className="flex flex-wrap gap-1.5">
              {[150, 300, 500, 1000, 1500].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDraftRewardCost(String(preset))}
                  className={cn(
                    'min-h-8 rounded-full border px-3 text-xs font-mono font-bold cursor-pointer',
                    draftRewardCost === String(preset)
                      ? 'border-space-border bg-space-soft text-space-text'
                      : 'border-border-default bg-bg-subtle text-text-muted'
                  )}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              type="number"
              min={10}
              step={10}
              required
              value={draftRewardCost}
              onChange={(e) => setDraftRewardCost(e.target.value)}
              className="w-full min-h-11 px-3.5 rounded-xl bg-bg-subtle border border-border-default text-sm font-mono tabular-nums text-text-primary focus:outline-none focus:border-space-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">الأيقونة</label>
            <div className="grid grid-cols-3 gap-2">
              {REWARD_ICON_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setDraftRewardIcon(opt.key)}
                  className={cn(
                    'min-h-10 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer',
                    draftRewardIcon === opt.key
                      ? 'border-space-border bg-space-soft text-space-text'
                      : 'border-border-default bg-bg-subtle text-text-secondary'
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

      {/* Add Wishlist Item Modal */}
      <ResponsiveOverlay
        open={addWishOpen}
        onOpenChange={setAddWishOpen}
        kind="form"
        title="إضافة أمنية من الماليات"
        description="تُضاف مباشرة لقائمة أمنياتك في مساحة الماليات وتُربط بهدف أو رصيد نقاط"
        footer={
          <div className="flex justify-end gap-2 w-full">
            <button
              type="button"
              onClick={() => setAddWishOpen(false)}
              className="min-h-11 px-4 rounded-xl text-xs font-bold text-text-muted cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              form="rewards-add-wish-form"
              className="min-h-11 px-5 rounded-xl bg-space-primary text-space-primary-fg text-xs font-black cursor-pointer"
            >
              حفظ وربط
            </button>
          </div>
        }
      >
        <form id="rewards-add-wish-form" onSubmit={(e) => void handleCreateWishlist(e)} className="space-y-4 font-['Tajawal']">
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">الحاجة اللي نفسك تجيبها</label>
            <input
              type="text"
              autoFocus
              required
              value={wishTitle}
              onChange={(e) => setWishTitle(e.target.value)}
              placeholder="مثال: كتاب مميز، أداة عمل، رحلة قصيرة…"
              className="w-full min-h-11 px-3.5 rounded-xl bg-bg-subtle border border-border-default text-sm text-text-primary focus:outline-none focus:border-space-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">السعر التقديري (ج.م)</label>
            <input
              type="number"
              min={0}
              value={wishPrice}
              onChange={(e) => setWishPrice(e.target.value)}
              placeholder="مثال: 2500"
              className="w-full min-h-11 px-3.5 rounded-xl bg-bg-subtle border border-border-default text-sm font-mono tabular-nums text-text-primary focus:outline-none focus:border-space-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">ربط بهدف (اختياري)</label>
            <FormSelectPicker
              title="اختر هدفاً"
              value={wishPlanId}
              onChange={setWishPlanId}
              emptyLabel="بدون ربط بهدف"
              options={plans.filter((p) => !p.isArchived).map((p) => ({ value: p.id, label: p.title }))}
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">ربط بمكافأة نقاط (اختياري)</label>
            <FormSelectPicker
              title="اختر مكافأة نقاط"
              value={wishRewardId}
              onChange={setWishRewardId}
              emptyLabel="بدون ربط بنقاط"
              options={rewards.map((r) => ({ value: r.id, label: `${r.title} (${r.costPoints} ن)` }))}
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">وصف الشرط (اختياري)</label>
            <input
              type="text"
              value={wishTrigger}
              onChange={(e) => setWishTrigger(e.target.value)}
              placeholder="مثال: بعد إتمام المشروع أو جمع 800 نقطة"
              className="w-full min-h-10 px-3.5 rounded-xl bg-bg-subtle border border-border-default text-xs text-text-primary focus:outline-none focus:border-space-primary"
            />
          </div>
        </form>
      </ResponsiveOverlay>

      {/* Link Existing Wishlist Item Modal */}
      <ResponsiveOverlay
        open={Boolean(linkingWish)}
        onOpenChange={(open) => {
          if (!open) setLinkingWish(null);
        }}
        kind="form"
        title={`ربط «${linkingWish?.title ?? ''}»`}
        description="حدّد الهدف أو المحطة أو مكافأة النقاط التي تفتح هذه الأمنية"
        footer={
          <div className="flex justify-end gap-2 w-full">
            <button
              type="button"
              onClick={() => setLinkingWish(null)}
              className="min-h-11 px-4 rounded-xl text-xs font-bold text-text-muted cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              form="rewards-link-wish-form"
              className="min-h-11 px-5 rounded-xl bg-space-primary text-space-primary-fg text-xs font-black cursor-pointer"
            >
              حفظ الربط
            </button>
          </div>
        }
      >
        <form id="rewards-link-wish-form" onSubmit={(e) => void handleSaveLink(e)} className="space-y-4 font-['Tajawal']">
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">الهدف المرتبط</label>
            <FormSelectPicker
              title="اختر هدفاً"
              value={linkPlanId}
              onChange={(val) => {
                setLinkPlanId(val);
                setLinkMsId('');
              }}
              emptyLabel="بدون ربط بهدف"
              options={plans.filter((p) => !p.isArchived).map((p) => ({ value: p.id, label: p.title }))}
            />
          </div>
          {linkMilestoneOptions.length > 0 && (
            <div>
              <label className="block text-xs font-bold text-text-secondary mb-1.5">المحطة التي تفتح الأمنية</label>
              <FormSelectPicker
                title="اختر محطة"
                value={linkMsId}
                onChange={setLinkMsId}
                emptyLabel="أي إتمام للهدف بالكامل"
                options={linkMilestoneOptions}
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">مكافأة النقاط المرتبطة</label>
            <FormSelectPicker
              title="اختر مكافأة نقاط"
              value={linkRewardId}
              onChange={setLinkRewardId}
              emptyLabel="بدون ربط بنقاط"
              options={rewards.map((r) => ({ value: r.id, label: `${r.title} (${r.costPoints} ن)` }))}
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">وصف الشرط</label>
            <input
              type="text"
              value={linkTrigger}
              onChange={(e) => setLinkTrigger(e.target.value)}
              placeholder="مثال: عند إتمام المحطة الثالثة أو 800 نقطة"
              className="w-full min-h-10 px-3.5 rounded-xl bg-bg-subtle border border-border-default text-xs text-text-primary focus:outline-none focus:border-space-primary"
            />
          </div>
        </form>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={Boolean(deleteRewardTarget)}
        tone="danger"
        title={`حذف مكافأة «${deleteRewardTarget?.title ?? ''}»؟`}
        description="ستُحذف من خزنة النقاط فقط."
        confirmLabel="حذف"
        cancelLabel="تراجع"
        onConfirm={handleDeleteRewardConfirmed}
        onCancel={() => setDeleteRewardTarget(null)}
      />
    </div>
  );
};
