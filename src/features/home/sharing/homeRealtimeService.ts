import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../../../lib/supabase';
import type { ShareGrant, SharePermission, ShareSectionScope, ShareStatus } from './shareModel';

export interface ParticipantProfile {
  userId: string;
  displayName: string;
}

export interface OnlineParticipant {
  userId: string;
  displayName: string;
  section: string;
  onlineAt: string;
}

export type HomeCollabEventKind =
  | 'inventory_added'
  | 'inventory_updated'
  | 'shopping_added'
  | 'shopping_bought'
  | 'shopping_stocked'
  | 'shopping_deleted'
  | 'task_toggled'
  | 'task_assigned'
  | 'recipe_saved'
  | 'share_invited'
  | 'share_responded'
  | 'share_permission_changed'
  | 'share_revoked';

export interface HomeCollabEvent {
  id: string;
  actorUserId: string;
  actorName: string;
  kind: HomeCollabEventKind;
  title: string;
  detail: string;
  at: string;
  // Optional structured metadata for smart 3-tier classification, coalescing & deep-linking
  roomOwnerId?: string;
  roomOwnerName?: string;
  entityType?: 'shopping' | 'inventory' | 'task' | 'recipe' | 'share';
  entityId?: string;
  targetRoute?: string;
  priority?: 'urgent' | 'normal';
  isOutOfStock?: boolean;
  itemName?: string;
  locationName?: string;
  grantId?: string;
}

export interface CloudCollabNotificationRow {
  id: string;
  actorUserId: string;
  actorName: string;
  roomOwnerId?: string;
  roomOwnerName?: string | null;
  kind: HomeCollabEventKind;
  tier: 'urgent' | 'milestone' | 'ambient';
  entityType?: 'shopping' | 'inventory' | 'task' | 'recipe' | 'share' | null;
  entityId?: string | null;
  targetRoute?: string | null;
  priority?: 'urgent' | 'normal' | null;
  isOutOfStock?: boolean;
  itemName?: string | null;
  grantId?: string | null;
  groupedItems?: string[];
  groupedCount?: number;
  title: string;
  detail: string;
  at: string;
  read: boolean;
  pinned?: boolean;
}

// Active subscribed channels multiplexed over Supabase's single WebSocket
const activeChannels = new Map<string, RealtimeChannel>();

function resolveEventTierForCloud(event: Pick<HomeCollabEvent, 'kind' | 'detail' | 'priority' | 'isOutOfStock'>): 'urgent' | 'milestone' | 'ambient' {
  switch (event.kind) {
    case 'share_invited':
    case 'share_revoked':
    case 'share_permission_changed':
    case 'task_assigned':
      return 'urgent';
    case 'inventory_updated':
      return event.isOutOfStock || event.detail.includes('نفاد') ? 'urgent' : 'ambient';
    case 'shopping_added':
      return event.priority === 'urgent' ? 'urgent' : 'ambient';
    case 'share_responded':
    case 'task_toggled':
    case 'shopping_bought':
    case 'shopping_stocked':
      return 'milestone';
    default:
      return 'ambient';
  }
}

function buildGroupKey(event: HomeCollabEvent, roomOwnerId: string): string | null {
  if (event.kind === 'shopping_bought') return `${roomOwnerId}:${event.actorUserId}:shopping_bought`;
  if (event.kind === 'shopping_added' && event.priority !== 'urgent') {
    return `${roomOwnerId}:${event.actorUserId}:shopping_added`;
  }
  if (event.kind === 'inventory_updated' && !event.isOutOfStock && !event.detail.includes('نفاد')) {
    return `${roomOwnerId}:${event.actorUserId}:inventory_updated`;
  }
  return null;
}

/**
 * Broadcasts a live collaboration event to connected family/friends (< 150ms)
 * AND best-effort persists it to `collab_notifications` so offline partners receive it on return.
 */
export function emitHomeCollabEvent(
  event: Omit<HomeCollabEvent, 'id' | 'at'>,
  targetRoomOwnerId?: string | null
): void {
  if (!isSupabaseConfigured()) return;
  const resolvedRoomOwnerId = targetRoomOwnerId ?? event.roomOwnerId ?? event.actorUserId;
  const payload: HomeCollabEvent = {
    ...event,
    roomOwnerId: resolvedRoomOwnerId,
    id:
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `ev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    at: new Date().toISOString(),
  };

  // 1) Instant Realtime Broadcast for currently online participants
  if (targetRoomOwnerId) {
    const ch = activeChannels.get(targetRoomOwnerId);
    if (ch) {
      void ch.send({ type: 'broadcast', event: 'home_action', payload });
    }
  } else {
    for (const ch of activeChannels.values()) {
      void ch.send({ type: 'broadcast', event: 'home_action', payload });
    }
  }

  // 2) Best-effort offline persistence in Supabase (silently skipped if offline or migration absent)
  if (resolvedRoomOwnerId) {
    const tier = resolveEventTierForCloud(payload);
    const groupKey = buildGroupKey(payload, resolvedRoomOwnerId);
    void Promise.resolve(
      supabase.rpc('emit_collab_notification', {
        p_room_owner_id: resolvedRoomOwnerId,
        p_event_kind: payload.kind,
        p_tier: tier,
        p_title: payload.title,
        p_detail: payload.detail,
        p_entity_type: payload.entityType ?? null,
        p_entity_id: payload.entityId ?? null,
        p_group_key: groupKey,
        p_payload: {
          actorName: payload.actorName,
          roomOwnerName: payload.roomOwnerName ?? null,
          targetRoute: payload.targetRoute ?? null,
          priority: payload.priority ?? null,
          isOutOfStock: Boolean(payload.isOutOfStock),
          itemName: payload.itemName ?? null,
          locationName: payload.locationName ?? null,
          grantId: payload.grantId ?? null,
        },
      })
    ).catch(() => {
      /* graceful fallback when offline or migration not yet deployed */
    });
  }
}

/**
 * Hydrates persisted offline notifications from Supabase (graceful [] fallback).
 */
export async function fetchCloudCollabNotifications(limit = 60): Promise<CloudCollabNotificationRow[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const { data, error } = await supabase.rpc('read_collab_notifications', { p_limit: limit });
    if (error || !Array.isArray(data)) return [];
    return data as CloudCollabNotificationRow[];
  } catch {
    return [];
  }
}

/**
 * Marks specific notification IDs (or all unread if omitted) as read in Supabase (graceful no-op on error).
 */
export async function markCloudNotificationsRead(ids?: string[]): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    const uuidOnly = ids?.filter(id => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));
    if (ids && (!uuidOnly || uuidOnly.length === 0)) return;
    await supabase.rpc('mark_collab_notifications_read', {
      p_ids: uuidOnly && uuidOnly.length > 0 ? uuidOnly : null,
    });
  } catch {
    /* ignore */
  }
}

/**
 * Fetches display names for users connected via share_grants (safe RPC: names only).
 */
export async function fetchShareParticipantProfiles(): Promise<Record<string, string>> {
  if (!isSupabaseConfigured()) return {};
  try {
    const { data, error } = await supabase.rpc('get_share_participant_profiles');
    if (error || !Array.isArray(data)) return {};
    const map: Record<string, string> = {};
    for (const row of data as Array<{ user_id?: string; display_name?: string }>) {
      if (row.user_id && row.display_name) {
        map[row.user_id] = row.display_name;
      }
    }
    return map;
  } catch {
    return {};
  }
}

/**
 * Claims any pending email invitations once the current user's email is verified.
 */
export async function claimPendingInvitesCloud(): Promise<number> {
  if (!isSupabaseConfigured()) return 0;
  try {
    const { data, error } = await supabase.rpc('claim_pending_share_grants');
    if (error) return 0;
    return typeof data === 'number' ? data : 0;
  } catch {
    return 0;
  }
}

/**
 * Fetches incoming share grants directly from Supabase (protected by own_or_received_share_grants RLS)
 * after claiming any newly verified email invitations.
 */
export async function fetchIncomingShareGrants(currentUserId: string): Promise<ShareGrant[]> {
  if (!isSupabaseConfigured() || !currentUserId) return [];
  try {
    await claimPendingInvitesCloud();
    const { data, error } = await supabase
      .from('share_grants')
      .select('*')
      .eq('shared_with_user_id', currentUserId)
      .neq('invited_by_user_id', currentUserId)
      .order('invited_at', { ascending: false });
    if (error || !Array.isArray(data)) return [];
    return data.map(row => ({
      id: String(row.id),
      invitedByUserId: String(row.invited_by_user_id),
      sharedWithUserId: row.shared_with_user_id ? String(row.shared_with_user_id) : null,
      invitedEmail: row.invited_email ? String(row.invited_email) : null,
      userSpaceId: row.user_space_id ? String(row.user_space_id) : null,
      taskId: row.task_id ? String(row.task_id) : null,
      projectId: row.project_id ? String(row.project_id) : null,
      goalPlanId: row.goal_plan_id ? String(row.goal_plan_id) : null,
      sectionScope: (row.section_scope || 'all') as ShareSectionScope,
      permission: (row.permission || 'view') as SharePermission,
      status: (row.status || 'pending') as ShareStatus,
      invitedAt: String(row.invited_at),
      respondedAt: row.responded_at ? String(row.responded_at) : null,
      revokedAt: row.revoked_at ? String(row.revoked_at) : null,
      partnerDisplayName: row.partner_display_name ? String(row.partner_display_name) : null,
    }));
  } catch {
    return [];
  }
}

/**
 * Responds to an incoming share invitation on Supabase via secure RPC.
 */
export async function respondToShareGrantCloud(
  grantId: string,
  decision: 'accepted' | 'declined'
): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  try {
    const { error } = await supabase.rpc('respond_to_share_grant', {
      p_grant_id: grantId,
      p_decision: decision,
    });
    return !error;
  } catch {
    return false;
  }
}

/**
 * Applies an atomic, idempotent inventory delta (+/-) on Supabase to prevent concurrent lost updates.
 */
export async function adjustInventoryDeltaCloud(
  batchId: string,
  delta: number,
  operationId: string,
  note = ''
): Promise<boolean> {
  if (!isSupabaseConfigured() || delta === 0) return false;
  try {
    const { error } = await supabase.rpc('adjust_inventory_batch_delta', {
      p_batch_id: batchId,
      p_delta: delta,
      p_operation_id: operationId,
      p_note: note,
    });
    return !error;
  } catch {
    return false;
  }
}

export interface HomeRealtimeCallbacks {
  onPresenceChange: (online: OnlineParticipant[]) => void;
  onRemoteChange: (table: string) => void;
  onCollabEvent?: (event: HomeCollabEvent) => void;
}

/**
 * Subscribes to Supabase Realtime (Presence + Broadcast Action Events + Postgres Changes)
 * ONLY while /home is open. Free-tier friendly (multiplexed over 1 WebSocket).
 */
export function subscribeHomeCollaboration(
  roomOwnerId: string,
  self: { userId: string; displayName: string; section: string },
  callbacks: HomeRealtimeCallbacks
): () => void {
  if (!isSupabaseConfigured() || !roomOwnerId || !self.userId) {
    return () => {};
  }

  let disposed = false;
  const channel = supabase.channel(`home-collab:${roomOwnerId}`, {
    config: {
      presence: { key: self.userId },
      broadcast: { self: false },
    },
  });

  activeChannels.set(roomOwnerId, channel);

  channel.on('presence', { event: 'sync' }, () => {
    if (disposed) return;
    const state = channel.presenceState<{
      userId: string;
      displayName: string;
      section: string;
      onlineAt: string;
    }>();
    const list: OnlineParticipant[] = [];
    for (const entries of Object.values(state)) {
      const latest = entries[entries.length - 1];
      if (latest && latest.userId !== self.userId) {
        list.push({
          userId: latest.userId,
          displayName: latest.displayName || 'عضو مشارك',
          section: latest.section || 'home',
          onlineAt: latest.onlineAt || new Date().toISOString(),
        });
      }
    }
    callbacks.onPresenceChange(list);
  });

  channel.on('broadcast', { event: 'home_action' }, ({ payload }) => {
    if (disposed || !payload) return;
    const ev = payload as HomeCollabEvent;
    if (ev.actorUserId === self.userId) return;
    callbacks.onCollabEvent?.(ev);
  });

  const watchedTables = [
    'shopping_items',
    'inventory_items',
    'household_items',
    'recipes',
    'life_tasks',
    'share_grants',
    'collab_notifications',
  ] as const;

  for (const table of watchedTables) {
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table },
      () => {
        if (!disposed) callbacks.onRemoteChange(table);
      }
    );
  }

  channel.subscribe(async status => {
    if (status === 'SUBSCRIBED' && !disposed) {
      try {
        await channel.track({
          userId: self.userId,
          displayName: self.displayName,
          section: self.section,
          onlineAt: new Date().toISOString(),
        });
      } catch {
        // Ignore transient track failures
      }
    }
  });

  return () => {
    disposed = true;
    if (activeChannels.get(roomOwnerId) === channel) {
      activeChannels.delete(roomOwnerId);
    }
    void supabase.removeChannel(channel);
  };
}
