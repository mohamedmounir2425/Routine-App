import { supabase, isSupabaseConfigured } from '../../../lib/supabase';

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
}

/**
 * Subscribes to Supabase Realtime (Presence + Postgres Changes) ONLY while /home is open.
 * Free-tier friendly: 1 channel per active user, cleaned up immediately on unmount.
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
    config: { presence: { key: self.userId } },
  });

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

  const watchedTables = [
    'shopping_items',
    'inventory_items',
    'household_items',
    'recipes',
    'share_grants',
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
    void supabase.removeChannel(channel);
  };
}
