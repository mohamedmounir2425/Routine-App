import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import NumberFlow from '@number-flow/react';
import { HandsClapping, Users } from '@phosphor-icons/react';
import { ArrowLeft, Check, Play, Send, Share2, X } from 'lucide-react';
import type { GoalPlan } from '../../../types';
import { cn } from '../../../lib/utils';
import { usePlansSharing } from './PlansSharingContext';
import { CHEER_PRESETS } from './plansSharingService';

interface PartnerPulseCardProps {
  activePlans: GoalPlan[];
  onStartQuickWarmup: () => void;
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (diffSec < 60) return 'الآن';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `منذ ${min} د`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `منذ ${hrs} س`;
  const days = Math.floor(hrs / 24);
  return `منذ ${days} يوم`;
}

export const PartnerPulseCard: React.FC<PartnerPulseCardProps> = ({
  activePlans,
  onStartQuickWarmup,
}) => {
  const navigate = useNavigate();
  const {
    pendingIncomingInvites,
    acceptedPartnerPlans,
    outgoingGrants,
    participantProfiles,
    notifications,
    respondToInvite,
    sendCheer,
    markNotificationRead,
    setPartnersSheetOpen,
  } = usePlansSharing();

  const [busyInviteId, setBusyInviteId] = useState<string | null>(null);
  const [cheerTargetPlanId, setCheerTargetPlanId] = useState<string | null>(null);

  const latestCheer = useMemo(
    () =>
      notifications.find((n) => n.kind === 'plan_encouragement') ?? null,
    [notifications]
  );

  // Pair outgoing grants with user's active plans to show who's walking with them
  const mySharedPlans = useMemo(() => {
    const planMap = new Map(activePlans.map((p) => [p.id, p]));
    const grouped = new Map<string, { plan: GoalPlan; partnerNames: string[]; acceptedCount: number }>();

    for (const grant of outgoingGrants) {
      if (!grant.goalPlanId) continue;
      const plan = planMap.get(grant.goalPlanId);
      if (!plan) continue;
      const name =
        (grant.sharedWithUserId && participantProfiles[grant.sharedWithUserId]) ||
        grant.partnerDisplayName ||
        grant.invitedEmail?.split('@')[0] ||
        'شريك';
      const entry = grouped.get(plan.id) ?? { plan, partnerNames: [], acceptedCount: 0 };
      entry.partnerNames.push(name);
      if (grant.status === 'accepted') entry.acceptedCount += 1;
      grouped.set(plan.id, entry);
    }
    return Array.from(grouped.values());
  }, [activePlans, outgoingGrants, participantProfiles]);

  const hasAnyCollaboration =
    pendingIncomingInvites.length > 0 ||
    Boolean(latestCheer) ||
    acceptedPartnerPlans.length > 0 ||
    mySharedPlans.length > 0;

  const handleRespond = async (grantId: string, decision: 'accepted' | 'declined') => {
    const grant = pendingIncomingInvites.find((g) => g.id === grantId);
    if (!grant || busyInviteId) return;
    setBusyInviteId(grantId);
    try {
      await respondToInvite(grant, decision);
    } finally {
      setBusyInviteId(null);
    }
  };

  // Quiet solo invitation when no collaboration exists yet
  if (!hasAnyCollaboration) {
    return (
      <section className="lg:col-span-12 rounded-2xl border border-dashed border-border-strong bg-bg-surface/80 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-space-soft text-space-text">
            <Users className="size-5" weight="duotone" />
          </span>
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-black text-text-primary">
              الأهداف أسهل مع شريك التزام
            </h3>
            <p className="text-[11px] sm:text-xs text-text-muted leading-relaxed">
              شارك خطة واحدة فقط مع صديق أو شريك ليظهر تشجيعه وتقدمه هنا دون كشف باقي مساحاتك.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setPartnersSheetOpen(true)}
          className="min-h-10 px-4 rounded-xl border border-space-border bg-space-soft text-space-text text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
        >
          <Share2 className="size-3.5" strokeWidth={2} />
          <span>شارك خطة الآن</span>
        </button>
      </section>
    );
  }

  return (
    <section className="lg:col-span-12 rounded-3xl border border-border-default bg-bg-surface p-4 sm:p-5 shadow-[var(--shadow-card)] space-y-3.5 shrink-0">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-amber-500/14 text-amber-600 dark:text-amber-400">
            <HandsClapping className="size-4.5" weight="duotone" />
          </span>
          <div>
            <h2 className="text-sm font-black text-text-primary m-0 leading-tight">
              نبض الشراكة
            </h2>
            <p className="text-[11px] text-text-muted m-0">
              دفعة حماس حقيقية من الأشخاص اللي ماشيين معاك
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setPartnersSheetOpen(true)}
          className="min-h-9 px-3 rounded-xl border border-border-default bg-bg-subtle hover:border-space-border text-[11px] font-bold text-text-secondary hover:text-text-primary cursor-pointer transition-colors"
        >
          إدارة الشركاء
        </button>
      </div>

      {/* 1. Pending Incoming Invites */}
      {pendingIncomingInvites.length > 0 && (
        <div className="space-y-2">
          {pendingIncomingInvites.map((grant) => {
            const inviterName =
              participantProfiles[grant.invitedByUserId] || grant.partnerDisplayName || 'شريك';
            return (
              <div
                key={grant.id}
                className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-space-border bg-space-soft/45 px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-space-primary text-xs font-black text-space-primary-fg">
                    {inviterName.trim().charAt(0)}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-text-primary truncate">
                      دعوة مشاركة هدف من {inviterName}
                    </div>
                    <div className="text-[11px] text-text-muted">
                      {grant.permission === 'edit' ? 'هدف مشترك (تعديل ومتابعة)' : 'شريك التزام (متابعة وتشجيع)'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busyInviteId === grant.id}
                    onClick={() => void handleRespond(grant.id, 'accepted')}
                    className="min-h-9 px-3 rounded-xl bg-success-base text-xs font-bold text-on-accent inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Check className="size-3.5" />
                    <span>قبول</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyInviteId === grant.id}
                    onClick={() => void handleRespond(grant.id, 'declined')}
                    className="min-h-9 px-3 rounded-xl border border-border-default bg-bg-surface text-xs font-bold text-text-muted hover:text-danger-text inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <X className="size-3.5" />
                    <span>رفض</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 2. Latest Human Cheer Spotlight (drives immediate 10-min action!) */}
      {latestCheer && (
        <div
          className={cn(
            'rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors',
            !latestCheer.read
              ? 'border-amber-500/40 bg-amber-500/8'
              : 'border-border-subtle bg-bg-subtle/50'
          )}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-amber-500/18 text-amber-700 dark:text-amber-300 text-xs font-black">
              {latestCheer.actorName.trim().charAt(0)}
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black text-text-primary truncate">
                  {latestCheer.actorName}
                </span>
                <span className="text-[10px] font-medium text-text-muted">
                  {formatRelativeTime(latestCheer.at)}
                </span>
              </div>
              <p className="m-0 text-xs text-text-secondary leading-relaxed">
                «{latestCheer.detail}»
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (!latestCheer.read) markNotificationRead(latestCheer.id);
                onStartQuickWarmup();
              }}
              className="min-h-10 px-3.5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Play className="size-3.5" strokeWidth={2} />
              <span>ابدأ 10 د الآن</span>
            </button>
            {latestCheer.entityId && latestCheer.roomOwnerId && (
              <button
                type="button"
                onClick={() => {
                  if (!latestCheer.read) markNotificationRead(latestCheer.id);
                  sendCheer({
                    ownerUserId: latestCheer.actorUserId || latestCheer.roomOwnerId,
                    goalPlanId: latestCheer.entityId!,
                    planTitle: latestCheer.itemName || 'الهدف المشترك',
                    message: 'شكراً على التشجيع — بدأت خطوة النهارده!',
                  });
                }}
                className="min-h-10 px-3 rounded-xl border border-border-default bg-bg-surface text-xs font-bold text-text-primary hover:border-space-border inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Send className="size-3.5 text-space-text" />
                <span>ردّ التحية</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* 3. Active Partner Plans Shared With Me (Momentum + 1-Tap Cheer) */}
      {acceptedPartnerPlans.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {acceptedPartnerPlans.map((item) => {
            const isExpanded = cheerTargetPlanId === item.plan.id;
            return (
              <div
                key={item.plan.id}
                className="rounded-2xl border border-border-default bg-bg-subtle/40 p-3.5 flex flex-col gap-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/plans/roadmap/${item.plan.id}`)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-start cursor-pointer"
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-space-soft text-xs font-black text-space-text">
                      {item.ownerName.trim().charAt(0)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-black text-text-primary">
                          {item.plan.title}
                        </span>
                      </div>
                      <span className="text-[11px] text-text-muted">
                        مع {item.ownerName} · {item.grant.permission === 'edit' ? 'هدف مشترك' : 'شريك التزام'}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setCheerTargetPlanId((prev) => (prev === item.plan.id ? null : item.plan.id))
                    }
                    className={cn(
                      'min-h-8.5 px-2.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors',
                      isExpanded
                        ? 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'border-border-default bg-bg-surface text-text-secondary hover:border-amber-500/40 hover:text-amber-600 dark:hover:text-amber-300'
                    )}
                  >
                    <HandsClapping className="size-3.5" weight="duotone" />
                    <span>تشجيع</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-bg-surface">
                    <div
                      className="h-full rounded-full bg-space-primary transition-all duration-300"
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                  <NumberFlow
                    value={item.progress}
                    suffix="%"
                    locales="en-US"
                    className="font-mono tabular-nums text-[11px] font-bold text-text-primary shrink-0"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px] text-text-muted">
                  <span className="truncate">
                    {item.latestCompletedMilestone
                      ? `آخر إنجاز: «${item.latestCompletedMilestone.title}»`
                      : 'في انتظار أول خطوة مكتملة'}
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate(`/plans/roadmap/${item.plan.id}`)}
                    className="inline-flex items-center gap-1 font-bold text-space-text shrink-0 cursor-pointer"
                  >
                    <span>الخريطة</span>
                    <ArrowLeft className="size-3" />
                  </button>
                </div>

                <AnimatePresence initial={false}>
                  {isExpanded && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="flex flex-wrap gap-1.5 border-t border-border-subtle pt-2.5">
                        {CHEER_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              sendCheer({
                                ownerUserId: item.grant.invitedByUserId,
                                goalPlanId: item.plan.id,
                                planTitle: item.plan.title,
                                message: preset.message,
                              });
                              setCheerTargetPlanId(null);
                            }}
                            className="min-h-8.5 rounded-full border border-amber-500/35 bg-amber-500/10 px-3 text-[11px] font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 cursor-pointer transition-colors"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}

      {/* 4. Compact row for my own plans that currently have partners */}
      {mySharedPlans.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle pt-3">
          <span className="text-[11px] font-bold text-text-muted">أهدافك المشتركة:</span>
          {mySharedPlans.map(({ plan, partnerNames, acceptedCount }) => (
            <button
              key={plan.id}
              type="button"
              onClick={() => navigate(`/plans/roadmap/${plan.id}`)}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border-default bg-bg-subtle px-3 text-[11px] font-bold text-text-primary hover:border-space-border cursor-pointer transition-colors"
            >
              <span className="max-w-[140px] truncate">{plan.title}</span>
              <span className="text-text-muted">
                · {partnerNames.slice(0, 2).join('، ')}
                {acceptedCount === 0 ? ' (معلّقة)' : ''}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
};
