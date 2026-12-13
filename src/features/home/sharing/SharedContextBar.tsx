import React, { useEffect, useMemo, useState } from 'react';
import { liveQuery } from 'dexie';
import { Link, useLocation } from 'react-router-dom';
import { App } from 'antd';
import { Check, Home, RefreshCw, Users, X } from 'lucide-react';
import { db } from '../../../db/database';
import { CURRENT_WORKSPACE } from '../../../db/workspaceScope';
import { useAuth } from '../../../context/AuthContext';
import { getShareScopeLabel, type ShareGrant } from './shareModel';
import { respondToShareInvite } from './shareRepository';
import {
  respondToShareGrantCloud,
  subscribeHomeCollaboration,
  type OnlineParticipant,
} from './homeRealtimeService';
import { useSharedHome } from './SharedHomeContext';

const AVATAR_COLORS = [
  'bg-emerald-500 text-white',
  'bg-sky-500 text-white',
  'bg-violet-500 text-white',
  'bg-amber-500 text-white',
];

function sectionFromPathname(pathname: string): string {
  if (pathname.startsWith('/home/shopping')) return 'المشتريات';
  if (pathname.startsWith('/home/inventory')) return 'خزين البيت';
  if (pathname.startsWith('/home/recipes')) return 'أكلات البيت';
  if (pathname.startsWith('/home/tasks')) return 'المهام المنزلية';
  return 'المنزل';
}

export const SharedContextBar: React.FC = () => {
  const { message } = App.useApp();
  const { pathname } = useLocation();
  const { user, triggerSync } = useAuth();
  const {
    activeSharedOwnerId,
    setActiveSharedOwnerId,
    availableSharedHomes,
    incomingGrants,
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
        activeParticipants: [] as Array<{ key: string; name: string; scope: string }>,
        roomOwnerId: null as string | null,
      };
    }
    const incoming: ShareGrant[] = [];
    const participantsMap = new Map<string, { key: string; name: string; scope: string }>();
    let sharedOwner: string | null = activeSharedOwnerId;

    for (const g of grants) {
      const isInviter = g.invitedByUserId === currentUserId;
      if (!isInviter && g.status === 'pending') {
        incoming.push(g);
      }
      if (g.status === 'accepted') {
        const otherId = isInviter ? (g.sharedWithUserId ?? g.invitedEmail ?? g.id) : g.invitedByUserId;
        if (!isInviter && !sharedOwner) sharedOwner = g.invitedByUserId;
        const resolvedName =
          (g.sharedWithUserId && isInviter
            ? profiles[g.sharedWithUserId]
            : !isInviter
              ? profiles[g.invitedByUserId]
              : undefined) ||
          g.partnerDisplayName ||
          g.invitedEmail ||
          'عضو مشارك';
        if (!participantsMap.has(otherId)) {
          participantsMap.set(otherId, {
            key: otherId,
            name: resolvedName,
            scope: getShareScopeLabel(g.sectionScope),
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

  // Subscribe to Supabase Realtime for live presence + instant shared updates
  useEffect(() => {
    if (!currentUserId || !user) {
      setOnlineUsers([]);
      return;
    }
    const targetRoom = roomOwnerId || currentUserId;
    const selfName =
      (user.user_metadata?.full_name as string | undefined) ||
      user.email?.split('@')[0] ||
      'عضو';

    let syncTimer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = subscribeHomeCollaboration(
      targetRoom,
      { userId: currentUserId, displayName: selfName, section: sectionFromPathname(pathname) },
      {
        onPresenceChange: setOnlineUsers,
        onRemoteChange: table => {
          clearTimeout(syncTimer);
          syncTimer = setTimeout(() => {
            if (table === 'share_grants') {
              void refreshIncomingGrants();
            }
            if (activeSharedOwnerId) {
              void refreshSharedHome();
            } else {
              void triggerSync();
            }
          }, 450);
        },
      }
    );

    return () => {
      clearTimeout(syncTimer);
      unsubscribe();
    };
  }, [
    roomOwnerId,
    currentUserId,
    user,
    pathname,
    activeSharedOwnerId,
    triggerSync,
    refreshIncomingGrants,
    refreshSharedHome,
  ]);

  if (
    pendingIncoming.length === 0 &&
    activeParticipants.length === 0 &&
    availableSharedHomes.length === 0
  ) {
    return null;
  }

  const handleRespond = async (grant: ShareGrant, decision: 'accepted' | 'declined') => {
    if (busyId) return;
    setBusyId(grant.id);
    try {
      const ok = await respondToShareGrantCloud(grant.id, decision);
      if (!ok) {
        await respondToShareInvite(grant.id, decision, currentUserId ?? undefined);
      }
      await refreshIncomingGrants();
      if (decision === 'accepted' && grant.userSpaceId === 'home') {
        setActiveSharedOwnerId(grant.invitedByUserId);
      }
      message.success(decision === 'accepted' ? 'تم قبول المشاركة وفتح المساحة المشتركة!' : 'تم رفض الدعوة.');
      void triggerSync();
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'تعذر تحديث الدعوة.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="mb-3 flex flex-col gap-2" dir="rtl">
      {/* 1. Incoming invitations banner */}
      {pendingIncoming.map(grant => {
        const inviterName = profiles[grant.invitedByUserId] || grant.partnerDisplayName || 'مستخدم';
        return (
          <div
            key={grant.id}
            className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-home-accent/35 bg-home-selection/60 px-3.5 py-2.5"
          >
            <div className="min-w-0 flex-1 text-xs">
              <span className="font-extrabold text-home-text">دعوة مشاركة من {inviterName}</span>
              <span className="ms-1.5 text-home-muted">
                ({grant.taskId ? 'مهمة مشتركة' : getShareScopeLabel(grant.sectionScope)} ·{' '}
                {grant.permission === 'edit' ? 'مشاهدة وتعديل' : 'مشاهدة فقط'})
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={busyId === grant.id}
                onClick={() => void handleRespond(grant, 'accepted')}
                className="inline-flex h-8 items-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <Check size={13} /> قبول
              </button>
              <button
                type="button"
                disabled={busyId === grant.id}
                onClick={() => void handleRespond(grant, 'declined')}
                className="inline-flex h-8 items-center gap-1 rounded-xl border border-home-border bg-home-panel px-2.5 text-xs font-bold text-home-muted hover:text-rose-500 disabled:opacity-50"
              >
                <X size={13} /> رفض
              </button>
            </div>
          </div>
        );
      })}

      {/* 2. Shared Home Switcher (for recipients with accepted home shares) */}
      {availableSharedHomes.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/8 px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveSharedOwnerId(null)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-xl px-3 font-bold transition-all ${
                activeSharedOwnerId === null
                  ? 'bg-home-panel text-home-text shadow-2xs border border-home-border'
                  : 'text-home-muted hover:text-home-text'
              }`}
            >
              <Home size={13} />
              <span>مساحتي الخاصة</span>
            </button>
            {availableSharedHomes.map(home => {
              const active = activeSharedOwnerId === home.ownerUserId;
              return (
                <button
                  key={home.ownerUserId}
                  type="button"
                  onClick={() => setActiveSharedOwnerId(home.ownerUserId)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-xl px-3 font-bold transition-all ${
                    active
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'border border-emerald-500/30 bg-home-panel/80 text-emerald-700 hover:border-emerald-500 dark:text-emerald-300'
                  }`}
                >
                  <Users size={13} />
                  <span>منزل {home.ownerDisplayName} (مشترك)</span>
                </button>
              );
            })}
          </div>

          {activeSharedOwnerId && (
            <button
              type="button"
              disabled={loadingShared}
              onClick={() => void refreshSharedHome()}
              className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-bold text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300"
            >
              <RefreshCw size={12} className={loadingShared ? 'animate-spin' : ''} />
              <span>تحديث</span>
            </button>
          )}
        </div>
      )}

      {/* 3. Active shared participants & live presence pill */}
      {activeParticipants.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-home-border bg-home-panel/90 px-3.5 py-2 text-xs shadow-2xs">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex -space-x-1.5 space-x-reverse">
              {activeParticipants.slice(0, 3).map((p, idx) => (
                <span
                  key={p.key}
                  title={`${p.name} — ${p.scope}`}
                  className={`grid size-6 place-items-center rounded-full border-2 border-home-panel text-[10px] font-extrabold ${AVATAR_COLORS[idx % AVATAR_COLORS.length]}`}
                >
                  {p.name.trim().charAt(0)}
                </span>
              ))}
              {activeParticipants.length > 3 && (
                <span className="grid size-6 place-items-center rounded-full border-2 border-home-panel bg-home-raised text-[10px] font-bold text-home-muted">
                  +{activeParticipants.length - 3}
                </span>
              )}
            </div>

            <span className="font-bold text-home-text">
              مشترك مع:{' '}
              {activeParticipants
                .slice(0, 3)
                .map(p => p.name)
                .join('، ')}
            </span>

            {onlineUsers.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
                <span>
                  {onlineUsers[0].displayName} في {onlineUsers[0].section} الآن
                </span>
              </span>
            )}
          </div>

          <Link
            to="/home/sharing"
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-home-accent no-underline hover:bg-home-raised"
          >
            <Users size={13} />
            <span>إدارة المشاركة</span>
          </Link>
        </div>
      )}
    </div>
  );
};
