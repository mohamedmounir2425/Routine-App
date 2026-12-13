import React, { useEffect, useMemo, useState } from 'react';
import { liveQuery } from 'dexie';
import { Link, useLocation } from 'react-router-dom';
import { App } from 'antd';
import { Check, Users, X } from 'lucide-react';
import { db } from '../../../db/database';
import { CURRENT_WORKSPACE } from '../../../db/workspaceScope';
import { useAuth } from '../../../context/AuthContext';
import { getShareScopeLabel, type ShareGrant } from './shareModel';
import { respondToShareInvite } from './shareRepository';
import {
  fetchIncomingShareGrants,
  fetchShareParticipantProfiles,
  respondToShareGrantCloud,
  subscribeHomeCollaboration,
  type OnlineParticipant,
} from './homeRealtimeService';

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

  const currentUserId = CURRENT_WORKSPACE.startsWith('user:') ? CURRENT_WORKSPACE.slice(5) : null;
  const [localGrants, setLocalGrants] = useState<ShareGrant[]>([]);
  const [incomingCloudGrants, setIncomingCloudGrants] = useState<ShareGrant[]>([]);
  const [profiles, setProfiles] = useState<Record<string, string>>({});
  const [onlineUsers, setOnlineUsers] = useState<OnlineParticipant[]>([]);
  const [busyId, setBusyId] = useState('');

  useEffect(() => {
    const sub = liveQuery(() => db.shareGrants.toArray()).subscribe({
      next: setLocalGrants,
    });
    return () => sub.unsubscribe();
  }, []);

  const refreshCloudSharing = useMemo(
    () => async () => {
      if (!currentUserId || !user) return;
      const [incoming, map] = await Promise.all([
        fetchIncomingShareGrants(currentUserId),
        fetchShareParticipantProfiles(),
      ]);
      setIncomingCloudGrants(incoming);
      setProfiles(map);
    },
    [currentUserId, user]
  );

  useEffect(() => {
    if (!currentUserId || !user) {
      setIncomingCloudGrants([]);
      return;
    }
    void refreshCloudSharing();
    const onFocus = () => {
      void refreshCloudSharing();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [currentUserId, user, refreshCloudSharing]);

  const grants = useMemo(() => {
    const byId = new Map<string, ShareGrant>();
    for (const g of localGrants) byId.set(g.id, g);
    for (const g of incomingCloudGrants) byId.set(g.id, g);
    return [...byId.values()];
  }, [localGrants, incomingCloudGrants]);

  const { pendingIncoming, activeParticipants, roomOwnerId } = useMemo(() => {
    if (!currentUserId) {
      return { pendingIncoming: [] as ShareGrant[], activeParticipants: [] as Array<{ key: string; name: string; scope: string }>, roomOwnerId: null as string | null };
    }
    const incoming: ShareGrant[] = [];
    const participantsMap = new Map<string, { key: string; name: string; scope: string }>();
    let sharedOwner: string | null = null;

    for (const g of grants) {
      const isInviter = g.invitedByUserId === currentUserId;
      if (!isInviter && g.status === 'pending') {
        incoming.push(g);
      }
      if (g.status === 'accepted') {
        const otherId = isInviter ? (g.sharedWithUserId ?? g.invitedEmail ?? g.id) : g.invitedByUserId;
        if (!isInviter && !sharedOwner) sharedOwner = g.invitedByUserId;
        const resolvedName =
          (g.sharedWithUserId && isInviter ? profiles[g.sharedWithUserId] : !isInviter ? profiles[g.invitedByUserId] : undefined) ||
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
  }, [grants, currentUserId, profiles]);

  // Subscribe to Supabase Realtime for live presence + share_grants/home updates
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
              void refreshCloudSharing();
            }
            void triggerSync();
          }, 500);
        },
      }
    );

    return () => {
      clearTimeout(syncTimer);
      unsubscribe();
    };
  }, [roomOwnerId, currentUserId, user, pathname, triggerSync, refreshCloudSharing]);

  if (pendingIncoming.length === 0 && activeParticipants.length === 0) {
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
      await refreshCloudSharing();
      message.success(decision === 'accepted' ? 'تم قبول المشاركة بنجاح!' : 'تم رفض الدعوة.');
      void triggerSync();
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'تعذر تحديث الدعوة.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="mb-3 flex flex-col gap-2" dir="rtl">
      {/* Incoming invitations banner */}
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

      {/* Active shared participants & live presence bar */}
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
