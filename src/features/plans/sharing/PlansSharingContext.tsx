import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { liveQuery } from 'dexie';
import { toast } from 'sonner';
import { workspaceStorage } from '../../../db/workspaceScope';
import { useAuth } from '../../../context/AuthContext';
import type { ShareGrant } from '../../../db/sharing/shareModel';
import { sendPlanEncouragement } from '../../../db/sharing/collabNotificationService';
import { sounds } from '../../../utils/audio';
import {
  fetchAcceptedPartnerPlans,
  fetchIncomingPlanGrants,
  fetchOutgoingPlanGrants,
  fetchPlanCloudNotifications,
  fetchPlanParticipantProfiles,
  markPlanCloudNotificationsRead,
  respondToPlanInviteCloud,
  subscribePlansSharingRealtime,
  type PlanCollabNotification,
  type SharedPartnerPlan,
} from './plansSharingService';

const QUIET_KEY = 'plans_notif_quiet_v1';

interface PlansSharingContextValue {
  loading: boolean;
  pendingIncomingInvites: ShareGrant[];
  acceptedPartnerPlans: SharedPartnerPlan[];
  outgoingGrants: ShareGrant[];
  participantProfiles: Record<string, string>;
  notifications: PlanCollabNotification[];
  unreadCount: number;
  quietMode: boolean;
  notifOpen: boolean;
  setNotifOpen: (open: boolean) => void;
  partnersSheetOpen: boolean;
  setPartnersSheetOpen: (open: boolean) => void;
  refresh: () => Promise<void>;
  respondToInvite: (grant: ShareGrant, decision: 'accepted' | 'declined') => Promise<void>;
  sendCheer: (params: {
    ownerUserId: string;
    goalPlanId: string;
    planTitle: string;
    message?: string;
  }) => void;
  markNotificationRead: (id: string) => void;
  markAllRead: () => void;
  toggleQuietMode: () => void;
  getSharedPartnerPlan: (planId: string) => SharedPartnerPlan | null;
}

const PlansSharingContext = createContext<PlansSharingContextValue | null>(null);

function readQuietMode(): boolean {
  try {
    return workspaceStorage.getItem(QUIET_KEY) === '1';
  } catch {
    return false;
  }
}

export const PlansSharingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, openAuthModal } = useAuth();
  const currentUserId = user?.id ?? '';

  const [loading, setLoading] = useState(false);
  const [pendingIncomingInvites, setPendingIncomingInvites] = useState<ShareGrant[]>([]);
  const [acceptedPartnerPlans, setAcceptedPartnerPlans] = useState<SharedPartnerPlan[]>([]);
  const [outgoingGrants, setOutgoingGrants] = useState<ShareGrant[]>([]);
  const [participantProfiles, setParticipantProfiles] = useState<Record<string, string>>({});
  const [notifications, setNotifications] = useState<PlanCollabNotification[]>([]);
  const [quietMode, setQuietMode] = useState<boolean>(readQuietMode);
  const [notifOpen, setNotifOpen] = useState(false);
  const [partnersSheetOpen, setPartnersSheetOpen] = useState(false);

  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const hydratedRef = useRef(false);
  const quietModeRef = useRef(quietMode);
  quietModeRef.current = quietMode;

  const refresh = useCallback(async () => {
    if (!currentUserId) {
      setPendingIncomingInvites([]);
      setAcceptedPartnerPlans([]);
      setOutgoingGrants([]);
      setParticipantProfiles({});
      setNotifications([]);
      return;
    }

    setLoading(true);
    try {
      const [profiles, incoming, outgoing, notifs] = await Promise.all([
        fetchPlanParticipantProfiles(),
        fetchIncomingPlanGrants(currentUserId),
        fetchOutgoingPlanGrants(currentUserId),
        fetchPlanCloudNotifications(40),
      ]);

      setParticipantProfiles(profiles);
      setPendingIncomingInvites(incoming.filter((g) => g.status === 'pending'));
      setOutgoingGrants(outgoing);
      setNotifications(notifs);

      const partnerPlans = await fetchAcceptedPartnerPlans(incoming, profiles);
      setAcceptedPartnerPlans(partnerPlans);

      // Show toast ONLY for newly arrived notifications after initial hydration
      if (hydratedRef.current && !quietModeRef.current) {
        for (const n of notifs) {
          if (!n.read && !seenNotifIdsRef.current.has(n.id)) {
            if (
              n.kind === 'plan_encouragement' ||
              n.kind === 'plan_milestone_completed' ||
              n.kind === 'plan_checkin_added'
            ) {
              toast.success(n.detail || n.title);
            } else if (n.kind === 'plan_share_invited') {
              toast.info(n.detail || n.title);
            }
          }
        }
      }
      seenNotifIdsRef.current = new Set(notifs.map((n) => n.id));
      hydratedRef.current = true;
    } finally {
      setLoading(false);
    }
  }, [currentUserId]);

  useEffect(() => {
    hydratedRef.current = false;
    seenNotifIdsRef.current.clear();
    void refresh();
  }, [refresh]);

  // Keep outgoing grants synced when local Dexie shareGrants changes
  useEffect(() => {
    if (!currentUserId) return;
    const sub = liveQuery(() => fetchOutgoingPlanGrants(currentUserId)).subscribe({
      next: setOutgoingGrants,
    });
    return () => sub.unsubscribe();
  }, [currentUserId]);

  // Subscribe to realtime updates while inside /plans
  useEffect(() => {
    if (!currentUserId) return;
    let timer: number | undefined;
    const unsub = subscribePlansSharingRealtime(currentUserId, () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => void refresh(), 250);
    });
    return () => {
      if (timer) window.clearTimeout(timer);
      unsub();
    };
  }, [currentUserId, refresh]);

  const respondToInvite = useCallback(
    async (grant: ShareGrant, decision: 'accepted' | 'declined') => {
      const ok = await respondToPlanInviteCloud(grant.id, decision);
      if (!ok) {
        toast.error('تعذر الرد على الدعوة حالياً — تأكد من الاتصال بالإنترنت.');
        return;
      }
      if (decision === 'accepted') {
        sounds.playGoChime();
        toast.success('تم قبول المشاركة — ظهرت الخطة الآن في قائمتك');
      } else {
        toast('تم رفض الدعوة');
      }
      await refresh();
    },
    [refresh]
  );

  const sendCheer = useCallback(
    (params: { ownerUserId: string; goalPlanId: string; planTitle: string; message?: string }) => {
      if (!user?.id) {
        openAuthModal('signin');
        return;
      }
      const actorName = String(
        user.user_metadata?.user_name ||
          user.user_metadata?.full_name ||
          user.email?.split('@')[0] ||
          'شريك الالتزام'
      );
      sendPlanEncouragement({
        ownerUserId: params.ownerUserId,
        actorUserId: user.id,
        actorName,
        goalPlanId: params.goalPlanId,
        planTitle: params.planTitle,
        message: params.message,
      });
      sounds.playGoChime();
      toast.success(`وصل تشجيعك لـ «${params.planTitle}»`);
    },
    [user, openAuthModal]
  );

  const markNotificationRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    void markPlanCloudNotificationsRead([id]);
  }, []);

  const markAllRead = useCallback(() => {
    const ids = notifications.filter((n) => !n.read).map((n) => n.id);
    if (ids.length === 0) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    void markPlanCloudNotificationsRead(ids);
  }, [notifications]);

  const toggleQuietMode = useCallback(() => {
    setQuietMode((prev) => {
      const next = !prev;
      try {
        workspaceStorage.setItem(QUIET_KEY, next ? '1' : '0');
      } catch {
        /* ignore */
      }
      toast.info(next ? 'تم تفعيل وضع الهدوء لإشعارات الخطط' : 'تم تفعيل تنبيهات الخطط');
      return next;
    });
  }, []);

  const getSharedPartnerPlan = useCallback(
    (planId: string): SharedPartnerPlan | null =>
      acceptedPartnerPlans.find((item) => item.plan.id === planId) ?? null,
    [acceptedPartnerPlans]
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read && n.tier !== 'ambient').length,
    [notifications]
  );

  const value = useMemo<PlansSharingContextValue>(
    () => ({
      loading,
      pendingIncomingInvites,
      acceptedPartnerPlans,
      outgoingGrants,
      participantProfiles,
      notifications,
      unreadCount,
      quietMode,
      notifOpen,
      setNotifOpen,
      partnersSheetOpen,
      setPartnersSheetOpen,
      refresh,
      respondToInvite,
      sendCheer,
      markNotificationRead,
      markAllRead,
      toggleQuietMode,
      getSharedPartnerPlan,
    }),
    [
      loading,
      pendingIncomingInvites,
      acceptedPartnerPlans,
      outgoingGrants,
      participantProfiles,
      notifications,
      unreadCount,
      quietMode,
      notifOpen,
      partnersSheetOpen,
      refresh,
      respondToInvite,
      sendCheer,
      markNotificationRead,
      markAllRead,
      toggleQuietMode,
      getSharedPartnerPlan,
    ]
  );

  return <PlansSharingContext.Provider value={value}>{children}</PlansSharingContext.Provider>;
};

export function usePlansSharing(): PlansSharingContextValue {
  const ctx = useContext(PlansSharingContext);
  if (!ctx) {
    throw new Error('usePlansSharing must be used inside PlansSharingProvider');
  }
  return ctx;
}
