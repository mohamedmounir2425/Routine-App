import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { liveQuery } from 'dexie';
import { HandsClapping, Users } from '@phosphor-icons/react';
import { ArrowLeft, Check, Eye, Pencil, Share2, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../../../db/database';
import type { GoalPlan } from '../../../types';
import {
  getShareStatusLabel,
  type ShareGrant,
  type SharePermission,
} from '../../../db/sharing/shareModel';
import {
  revokeShareGrant,
  updateShareGrantPermission,
} from '../../../db/sharing/shareRepository';
import { useAuth } from '../../../context/AuthContext';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { QuickShareModal } from '../../../components/sharing/QuickShareModal';
import { usePlansSharing } from './PlansSharingContext';
import { CHEER_PRESETS } from './plansSharingService';

export const PartnersManageSheet: React.FC = () => {
  const navigate = useNavigate();
  const { user, openAuthModal, triggerSync } = useAuth();
  const {
    pendingIncomingInvites,
    acceptedPartnerPlans,
    outgoingGrants,
    participantProfiles,
    partnersSheetOpen,
    setPartnersSheetOpen,
    refresh,
    respondToInvite,
    sendCheer,
  } = usePlansSharing();

  const [myPlans, setMyPlans] = useState<GoalPlan[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<GoalPlan | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!partnersSheetOpen) return;
    const sub = liveQuery(async () => {
      const plans = await db.plans.toArray();
      return plans.filter((p) => p.status !== 'completed').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }).subscribe({ next: setMyPlans });
    return () => sub.unsubscribe();
  }, [partnersSheetOpen]);

  const planMap = new Map(myPlans.map((p) => [p.id, p]));

  const handleTogglePerm = async (grant: ShareGrant) => {
    const nextPerm: SharePermission = grant.permission === 'edit' ? 'view' : 'edit';
    setBusyId(grant.id);
    try {
      await updateShareGrantPermission(grant.id, nextPerm);
      if (user) void triggerSync();
      toast.success(nextPerm === 'edit' ? 'تحوّل إلى هدف مشترك' : 'تحوّل إلى شريك التزام');
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر تعديل الصلاحية');
    } finally {
      setBusyId(null);
    }
  };

  const handleRevoke = async (grant: ShareGrant) => {
    setBusyId(grant.id);
    try {
      await revokeShareGrant(grant.id);
      if (user) void triggerSync();
      toast.success('تم إلغاء المشاركة');
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر إلغاء المشاركة');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <ResponsiveOverlay
        open={partnersSheetOpen}
        onOpenChange={setPartnersSheetOpen}
        kind="details"
        title="شركاء الأهداف"
        description="شارك خطة واحدة فقط مع من تختار — باقي مساحاتك تبقى خاصة تماماً"
        icon={
          <div className="size-9 rounded-xl bg-space-soft text-space-text flex items-center justify-center shrink-0">
            <Users className="size-5" weight="duotone" />
          </div>
        }
        desktopClassName="max-w-lg"
      >
        <div className="space-y-5 font-['Tajawal']">
          {!user ? (
            <div className="rounded-2xl border border-border-default bg-bg-subtle p-5 text-center space-y-3">
              <p className="text-xs text-text-secondary leading-relaxed">
                سجّل الدخول لتفعيل مشاركة الخطط وإرسال واستقبال التشجيع مع شركائك عبر السحابة.
              </p>
              <button
                type="button"
                onClick={() => {
                  setPartnersSheetOpen(false);
                  openAuthModal('signin');
                }}
                className="min-h-11 px-5 rounded-xl bg-space-primary text-space-primary-fg text-xs font-black cursor-pointer"
              >
                تسجيل الدخول
              </button>
            </div>
          ) : (
            <>
              {/* 1. Incoming Invites */}
              {pendingIncomingInvites.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-black text-text-secondary">دعوات واردة</h3>
                  {pendingIncomingInvites.map((grant) => {
                    const inviterName =
                      participantProfiles[grant.invitedByUserId] || grant.partnerDisplayName || 'شريك';
                    return (
                      <div
                        key={grant.id}
                        className="rounded-2xl border border-space-border bg-space-soft/45 p-3 space-y-2.5"
                      >
                        <div className="text-xs font-extrabold text-text-primary">
                          دعوة مشاركة هدف من {inviterName}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => void respondToInvite(grant, 'accepted')}
                            className="min-h-9 rounded-xl bg-success-base text-xs font-bold text-on-accent inline-flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Check className="size-3.5" />
                            <span>قبول</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void respondToInvite(grant, 'declined')}
                            className="min-h-9 rounded-xl border border-border-default bg-bg-surface text-xs font-bold text-text-muted hover:text-danger-text inline-flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <X className="size-3.5" />
                            <span>رفض</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </section>
              )}

              {/* 2. Quick pick a plan to share */}
              <section className="space-y-2">
                <h3 className="text-xs font-black text-text-secondary">مشاركة خطة من خططك</h3>
                {myPlans.length === 0 ? (
                  <p className="text-xs text-text-muted">أضف خطة أولاً لتتمكن من مشاركتها.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {myPlans.map((plan) => (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => setSelectedPlan(plan)}
                        className="min-h-9.5 px-3 rounded-xl border border-border-default bg-bg-subtle hover:border-space-border text-xs font-bold text-text-primary inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Share2 className="size-3.5 text-space-text shrink-0" />
                        <span className="max-w-[180px] truncate">{plan.title}</span>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              {/* 3. Plans I shared with others */}
              {outgoingGrants.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-black text-text-secondary">خطط شاركتها مع آخرين</h3>
                  <div className="space-y-2">
                    {outgoingGrants.map((grant) => {
                      const planTitle =
                        (grant.goalPlanId && planMap.get(grant.goalPlanId)?.title) || 'خطة';
                      const partnerName =
                        (grant.sharedWithUserId && participantProfiles[grant.sharedWithUserId]) ||
                        grant.partnerDisplayName ||
                        grant.invitedEmail ||
                        'شريك';
                      return (
                        <div
                          key={grant.id}
                          className="rounded-2xl border border-border-default bg-bg-subtle/50 p-3 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-xs font-extrabold text-text-primary">
                              {planTitle}
                            </div>
                            <div className="truncate text-[11px] text-text-muted">
                              {partnerName} · {getShareStatusLabel(grant.status)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={busyId === grant.id}
                              onClick={() => void handleTogglePerm(grant)}
                              className="min-h-8.5 px-2.5 rounded-lg border border-border-default bg-bg-surface text-[11px] font-bold text-text-primary inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              {grant.permission === 'edit' ? (
                                <Pencil className="size-3" />
                              ) : (
                                <Eye className="size-3" />
                              )}
                              <span>{grant.permission === 'edit' ? 'مشترك' : 'متابع'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyId === grant.id}
                              aria-label="إلغاء المشاركة"
                              onClick={() => void handleRevoke(grant)}
                              className="grid size-8.5 place-items-center rounded-lg text-text-muted hover:bg-danger-soft hover:text-danger-text cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 4. Plans shared with me */}
              {acceptedPartnerPlans.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-black text-text-secondary">خطط مشتركة معي</h3>
                  <div className="space-y-2">
                    {acceptedPartnerPlans.map((item) => (
                      <div
                        key={item.plan.id}
                        className="rounded-2xl border border-border-default bg-bg-subtle/50 p-3 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-extrabold text-text-primary">
                            {item.plan.title}
                          </div>
                          <div className="text-[11px] text-text-muted">
                            {item.ownerName} · {item.progress}%
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              sendCheer({
                                ownerUserId: item.grant.invitedByUserId,
                                goalPlanId: item.plan.id,
                                planTitle: item.plan.title,
                                message: CHEER_PRESETS[0].message,
                              })
                            }
                            className="min-h-8.5 px-2.5 rounded-lg border border-amber-500/35 bg-amber-500/10 text-[11px] font-bold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <HandsClapping className="size-3.5" weight="duotone" />
                            <span>تشجيع</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPartnersSheetOpen(false);
                              navigate(`/plans/roadmap/${item.plan.id}`);
                            }}
                            className="min-h-8.5 px-2.5 rounded-lg border border-border-default bg-bg-surface text-[11px] font-bold text-space-text inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span>فتح</span>
                            <ArrowLeft className="size-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </ResponsiveOverlay>

      {selectedPlan && (
        <QuickShareModal
          open={Boolean(selectedPlan)}
          onOpenChange={(open) => {
            if (!open) setSelectedPlan(null);
          }}
          goalPlanId={selectedPlan.id}
          goalPlanTitle={selectedPlan.title}
          onChanged={() => void refresh()}
        />
      )}
    </>
  );
};
