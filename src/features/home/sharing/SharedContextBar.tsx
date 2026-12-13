import React, { useEffect, useMemo, useRef, useState } from 'react';
import { liveQuery } from 'dexie';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { App, Tooltip } from 'antd';
import { Bell, Check, Home, ListChecks, RefreshCw, Share2, Users, X } from 'lucide-react';
import { db } from '../../../db/database';
import { CURRENT_WORKSPACE } from '../../../db/workspaceScope';
import { useAuth } from '../../../context/AuthContext';
import { getShareScopeLabel, type ShareGrant } from './shareModel';
import { respondToShareInvite } from './shareRepository';
import {
  emitHomeCollabEvent,
  respondToShareGrantCloud,
  subscribeHomeCollaboration,
  type HomeCollabEvent,
  type OnlineParticipant,
} from './homeRealtimeService';
import { useSharedHome } from './SharedHomeContext';
import { pushCollabNotification } from './notificationCenterStore';
import { NotificationCenterPopover } from './NotificationCenterPopover';

const AVATAR_COLORS = [
  'bg-emerald-600 text-white',
  'bg-sky-600 text-white',
  'bg-violet-600 text-white',
  'bg-amber-600 text-white',
];

function sectionFromPathname(pathname: string): string {
  if (pathname.startsWith('/home/shopping')) return 'المشتريات';
  if (pathname.startsWith('/home/inventory')) return 'خزين البيت';
  if (pathname.startsWith('/home/recipes')) return 'أكلات البيت';
  if (pathname.startsWith('/home/tasks')) return 'المهام المنزلية';
  return 'المنزل';
}

export const SharedContextBar: React.FC = () => {
  const { message, notification } = App.useApp();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, triggerSync } = useAuth();
  const seenEventIdsRef = useRef<Set<string>>(new Set());
  const {
    activeSharedOwnerId,
    setActiveSharedOwnerId,
    availableSharedHomes,
    incomingGrants,
    sharedWithMeTasks,
    participantProfiles: profiles,
    loadingShared,
    refreshSharedHome,
    refreshIncomingGrants,
  } = useSharedHome();

  const currentUserId = CURRENT_WORKSPACE.startsWith('user:') ? CURRENT_WORKSPACE.slice(5) : null;
  const [localGrants, setLocalGrants] = useState<ShareGrant[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<OnlineParticipant[]>([]);
  const [busyId, setBusyId] = useState('');

  useEffect(() => {
    const sub = liveQuery(() => db.shareGrants.toArray()).subscribe({
      next: setLocalGrants,
    });
    return () => sub.unsubscribe();
  }, []);

  useEffect(() => {
    const onFocus = () => {
      void refreshIncomingGrants();
      if (activeSharedOwnerId) void refreshSharedHome();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refreshIncomingGrants, refreshSharedHome, activeSharedOwnerId]);

  const grants = useMemo(() => {
    const byId = new Map<string, ShareGrant>();
    for (const g of localGrants) byId.set(g.id, g);
    for (const g of incomingGrants) byId.set(g.id, g);
    return [...byId.values()];
  }, [localGrants, incomingGrants]);

  const { pendingIncoming, activeParticipants, roomOwnerId } = useMemo(() => {
    if (!currentUserId) {
      return {
        pendingIncoming: [] as ShareGrant[],
        activeParticipants: [] as Array<{ key: string; name: string; scope: string; userId?: string }>,
        roomOwnerId: null as string | null,
      };
    }
    const incoming: ShareGrant[] = [];
    const participantsMap = new Map<string, { key: string; name: string; scope: string; userId?: string }>();
    let sharedOwner: string | null = activeSharedOwnerId;

    for (const g of grants) {
      const isInviter = g.invitedByUserId === currentUserId;
      if (!isInviter && g.status === 'pending') {
        incoming.push(g);
      }
      if (g.status === 'accepted') {
        const otherUid = isInviter ? (g.sharedWithUserId ?? undefined) : g.invitedByUserId;
        const otherKey = otherUid ?? g.invitedEmail ?? g.id;
        if (!isInviter && !sharedOwner) sharedOwner = g.invitedByUserId;
        const resolvedName =
          (otherUid ? profiles[otherUid] : undefined) ||
          g.partnerDisplayName ||
          g.invitedEmail ||
          'عضو مشارك';
        if (!participantsMap.has(otherKey)) {
          participantsMap.set(otherKey, {
            key: otherKey,
            userId: otherUid,
            name: resolvedName,
            scope: g.taskId ? 'مهمة مشتركة' : getShareScopeLabel(g.sectionScope),
          });
        }
      }
    }

    return {
      pendingIncoming: incoming,
      activeParticipants: [...participantsMap.values()],
      roomOwnerId: sharedOwner || (participantsMap.size > 0 ? currentUserId : null),
    };
  }, [grants, currentUserId, profiles, activeSharedOwnerId]);

  const connectedRoomIds = useMemo(() => {
    if (!currentUserId) return [] as string[];
    const set = new Set<string>([currentUserId]);
    if (roomOwnerId) set.add(roomOwnerId);
    for (const h of availableSharedHomes) set.add(h.ownerUserId);
    for (const t of sharedWithMeTasks) set.add(t.ownerUserId);
    return [...set];
  }, [currentUserId, roomOwnerId, availableSharedHomes, sharedWithMeTasks]);

  const roomIdsKey = connectedRoomIds.join('|');

  useEffect(() => {
    if (!currentUserId || !user || connectedRoomIds.length === 0) {
      setOnlineUsers([]);
      return;
    }
    const selfName =
      (user.user_metadata?.full_name as string | undefined) ||
      user.email?.split('@')[0] ||
      'عضو';

    const presenceByRoom = new Map<string, OnlineParticipant[]>();
    const syncMergedPresence = () => {
      const merged = new Map<string, OnlineParticipant>();
      for (const list of presenceByRoom.values()) {
        for (const p of list) merged.set(p.userId, p);
      }
      setOnlineUsers([...merged.values()]);
    };

    let syncTimer: ReturnType<typeof setTimeout> | undefined;
    const scheduleRefresh = (refreshGrants = false) => {
      clearTimeout(syncTimer);
      syncTimer = setTimeout(() => {
        if (refreshGrants) void refreshIncomingGrants();
        if (activeSharedOwnerId) void refreshSharedHome();
        else void triggerSync();
      }, 250);
    };

    const handleCollabEvent = (ev: HomeCollabEvent) => {
      if (seenEventIdsRef.current.has(ev.id)) return;
      seenEventIdsRef.current.add(ev.id);
      if (seenEventIdsRef.current.size > 100) {
        const first = seenEventIdsRef.current.values().next().value;
        if (first) seenEventIdsRef.current.delete(first);
      }

      pushCollabNotification(ev);

      notification.open({
        message: (
          <span className="font-['Tajawal'] text-xs font-extrabold">
            {ev.actorName} · {ev.title}
          </span>
        ),
        description: (
          <span className="font-['Tajawal'] text-xs text-home-muted">{ev.detail}</span>
        ),
        icon: <Bell size={16} className="text-emerald-500" />,
        placement: 'topLeft',
        duration: 4.5,
      });

      scheduleRefresh(ev.kind === 'share_invited' || ev.kind === 'share_responded' || ev.kind === 'task_toggled');
    };

    const unsubscribers = connectedRoomIds.map(roomId =>
      subscribeHomeCollaboration(
        roomId,
        { userId: currentUserId, displayName: selfName, section: sectionFromPathname(pathname) },
        {
          onPresenceChange: list => {
            presenceByRoom.set(roomId, list);
            syncMergedPresence();
          },
          onRemoteChange: table => {
            scheduleRefresh(table === 'share_grants' || table === 'life_tasks');
          },
          onCollabEvent: handleCollabEvent,
        }
      )
    );

    return () => {
      clearTimeout(syncTimer);
      unsubscribers.forEach(unsub => unsub());
    };
  }, [
    roomIdsKey,
    currentUserId,
    user,
    pathname,
    activeSharedOwnerId,
    notification,
    triggerSync,
    refreshIncomingGrants,
    refreshSharedHome,
  ]);

  if (
    pendingIncoming.length === 0 &&
    activeParticipants.length === 0 &&
    availableSharedHomes.length === 0 &&
    sharedWithMeTasks.length === 0
  ) {
    return null;
  }

  const onlineIds = new Set(onlineUsers.map(u => u.userId));

  const handleRespond = async (grant: ShareGrant, decision: 'accepted' | 'declined') => {
    if (busyId) return;
    setBusyId(grant.id);
    try {
      const ok = await respondToShareGrantCloud(grant.id, decision);
      if (!ok) {
        await respondToShareInvite(grant.id, decision, currentUserId ?? undefined);
      }
      await refreshIncomingGrants();
      if (decision === 'accepted') {
        if (currentUserId && user) {
          emitHomeCollabEvent(
            {
              actorUserId: currentUserId,
              actorName:
                (user.user_metadata?.full_name as string | undefined) ||
                user.email?.split('@')[0] ||
                'عضو',
              kind: 'share_responded',
              title: 'قبول المشاركة',
              detail: grant.taskId
                ? 'قبل دعوة المهمة المشتركة'
                : `قبل دعوة مشاركة ${getShareScopeLabel(grant.sectionScope)}`,
            },
            grant.invitedByUserId
          );
        }
        if (grant.userSpaceId === 'home') {
          setActiveSharedOwnerId(grant.invitedByUserId);
        } else if (grant.taskId) {
          navigate('/home/tasks');
        }
      }
      message.success(decision === 'accepted' ? 'تم قبول المشاركة!' : 'تم رفض الدعوة.');
      void triggerSync();
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'تعذر تحديث الدعوة.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="mb-3.5 flex flex-col gap-2" dir="rtl">
      {/* Pending incoming invitations (only shown when action is needed) */}
      {pendingIncoming.map(grant => {
        const inviterName = profiles[grant.invitedByUserId] || grant.partnerDisplayName || 'عضو';
        return (
          <div
            key={grant.id}
            className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-home-accent/35 bg-home-selection/65 px-3.5 py-2"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2.5 text-xs">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-home-button text-[11px] font-extrabold text-home-button-text">
                {inviterName.trim().charAt(0)}
              </span>
              <div className="min-w-0">
                <span className="font-extrabold text-home-text">دعوة من {inviterName}</span>
                <span className="ms-1.5 text-home-muted">
                  · {grant.taskId ? 'مهمة مشتركة' : getShareScopeLabel(grant.sectionScope)} (
                  {grant.permission === 'edit' ? 'تعديل' : 'مشاهدة فقط'})
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={busyId === grant.id}
                onClick={() => void handleRespond(grant, 'accepted')}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <Check size={13} /> قبول
              </button>
              <button
                type="button"
                disabled={busyId === grant.id}
                onClick={() => void handleRespond(grant, 'declined')}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-home-border bg-home-panel px-2.5 text-xs font-bold text-home-muted hover:text-rose-500 disabled:opacity-50"
              >
                <X size={13} /> رفض
              </button>
            </div>
          </div>
        );
      })}

      {/* Single unified ClickUp/Linear-style collaboration bar */}
      {(availableSharedHomes.length > 0 || activeParticipants.length > 0 || sharedWithMeTasks.length > 0) && (
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-xl border border-home-border bg-home-panel/90 px-3 py-1.5 text-xs shadow-2xs">
          {/* Right side: Workspace Switcher + Shared Tasks shortcut */}
          <div className="flex flex-wrap items-center gap-1.5">
            {availableSharedHomes.length > 0 && (
              <div className="inline-flex items-center gap-1 rounded-lg bg-home-raised p-0.5">
                <button
                  type="button"
                  onClick={() => setActiveSharedOwnerId(null)}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[11.5px] font-bold transition-all ${
                    activeSharedOwnerId === null
                      ? 'bg-home-panel text-home-text shadow-2xs'
                      : 'text-home-muted hover:text-home-text'
                  }`}
                >
                  <Home size={12} />
                  <span>مساحتي</span>
                </button>
                {availableSharedHomes.map(home => {
                  const active = activeSharedOwnerId === home.ownerUserId;
                  return (
                    <button
                      key={home.ownerUserId}
                      type="button"
                      onClick={() => setActiveSharedOwnerId(home.ownerUserId)}
                      className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[11.5px] font-bold transition-all ${
                        active
                          ? 'bg-emerald-600 text-white shadow-2xs'
                          : 'text-home-muted hover:text-home-text'
                      }`}
                    >
                      <Users size={12} />
                      <span>منزل {home.ownerDisplayName}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {sharedWithMeTasks.length > 0 && !pathname.startsWith('/home/tasks') && (
              <Link
                to="/home/tasks"
                className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 text-[11.5px] font-bold text-sky-700 no-underline hover:bg-sky-500/15 dark:text-sky-300"
              >
                <ListChecks size={13} />
                <span>مهام مشتركة معي ({sharedWithMeTasks.length})</span>
              </Link>
            )}

            {activeSharedOwnerId && (
              <Tooltip title="تحديث البيانات المشتركة">
                <button
                  type="button"
                  disabled={loadingShared}
                  onClick={() => void refreshSharedHome()}
                  aria-label="تحديث البيانات المشتركة"
                  className="grid size-7 place-items-center rounded-lg text-home-muted hover:bg-home-raised hover:text-home-text"
                >
                  <RefreshCw size={13} className={loadingShared ? 'animate-spin' : ''} />
                </button>
              </Tooltip>
            )}
          </div>

          {/* Left side: Avatar stack + Live presence + Share CTA */}
          <div className="flex items-center gap-2">
            {activeParticipants.length > 0 && (
              <div className="flex items-center gap-2">
                <div className="flex -space-x-1.5 space-x-reverse">
                  {activeParticipants.slice(0, 4).map((p, idx) => {
                    const isOnline = Boolean(p.userId && onlineIds.has(p.userId));
                    return (
                      <Tooltip key={p.key} title={`${p.name} · ${p.scope}${isOnline ? ' (متواجد الآن)' : ''}`}>
                        <span
                          className={`relative grid size-6.5 place-items-center rounded-full border-2 border-home-panel text-[10px] font-extrabold ${AVATAR_COLORS[idx % AVATAR_COLORS.length]}`}
                        >
                          {p.name.trim().charAt(0)}
                          {isOnline && (
                            <span className="absolute -right-0.5 -bottom-0.5 size-2 rounded-full border border-home-panel bg-emerald-400" />
                          )}
                        </span>
                      </Tooltip>
                    );
                  })}
                  {activeParticipants.length > 4 && (
                    <span className="grid size-6.5 place-items-center rounded-full border-2 border-home-panel bg-home-raised text-[10px] font-bold text-home-muted">
                      +{activeParticipants.length - 4}
                    </span>
                  )}
                </div>
                {onlineUsers.length > 0 && (
                  <span className="hidden text-[11px] font-semibold text-emerald-600 sm:inline dark:text-emerald-400">
                    {onlineUsers[0].displayName} في {onlineUsers[0].section} الآن
                  </span>
                )}
              </div>
            )}

            <NotificationCenterPopover />

            <Link
              to="/home/sharing"
              className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-home-border bg-home-raised px-2.5 text-[11.5px] font-bold text-home-text no-underline transition-colors hover:border-home-accent hover:text-home-accent"
            >
              <Share2 size={12} />
              <span>مشاركة</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};
