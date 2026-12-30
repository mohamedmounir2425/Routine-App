import { isSupabaseConfigured, supabase } from '../../../lib/supabase';

export type WorkPresenceScopeKind = 'workspace' | 'workstream' | 'folder' | 'project' | 'all';

export interface WorkPresenceMember {
  userId: string;
  name: string;
  avatarUrl?: string;
  scopeKind: WorkPresenceScopeKind;
  scopeId: string;
  scopeLabel?: string;
  taskId?: string | null;
  taskTitle?: string | null;
  updatedAt: string;
}

export interface WorkPresencePayload {
  userId: string;
  name: string;
  avatarUrl?: string;
  scopeKind: WorkPresenceScopeKind;
  scopeId: string;
  scopeLabel?: string;
  taskId?: string | null;
  taskTitle?: string | null;
}

export interface WorkPresenceHandle {
  update: (payload: WorkPresencePayload) => void;
  dispose: () => void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Flattens Supabase Realtime presenceState() into a clean list of active teammates:
 * - excludes currentUserId (self)
 * - deduplicates multiple open tabs for the same userId (keeps newest updatedAt)
 * - sorts alphabetically by name
 */
export function flattenWorkPresenceState(
  presenceState: Record<string, unknown[]>,
  currentUserId: string | null
): WorkPresenceMember[] {
  const byUser = new Map<string, WorkPresenceMember>();

  for (const entries of Object.values(presenceState)) {
    if (!Array.isArray(entries)) continue;
    for (const raw of entries) {
      if (!isRecord(raw)) continue;
      const userId = typeof raw.userId === 'string' ? raw.userId : '';
      if (!userId || (currentUserId && userId === currentUserId)) continue;

      const updatedAt =
        typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : '';
      const existing = byUser.get(userId);
      if (existing && existing.updatedAt && updatedAt && existing.updatedAt >= updatedAt) {
        continue;
      }

      const scopeKindRaw = raw.scopeKind;
      const scopeKind: WorkPresenceScopeKind =
        scopeKindRaw === 'workspace' ||
        scopeKindRaw === 'workstream' ||
        scopeKindRaw === 'folder' ||
        scopeKindRaw === 'project'
          ? scopeKindRaw
          : 'all';

      byUser.set(userId, {
        userId,
        name:
          typeof raw.name === 'string' && raw.name.trim()
            ? raw.name.trim()
            : 'Member',
        avatarUrl:
          typeof raw.avatarUrl === 'string' && raw.avatarUrl.trim()
            ? raw.avatarUrl.trim()
            : undefined,
        scopeKind,
        scopeId: typeof raw.scopeId === 'string' ? raw.scopeId : 'all',
        scopeLabel:
          typeof raw.scopeLabel === 'string' && raw.scopeLabel.trim()
            ? raw.scopeLabel.trim()
            : undefined,
        taskId: typeof raw.taskId === 'string' && raw.taskId ? raw.taskId : null,
        taskTitle:
          typeof raw.taskTitle === 'string' && raw.taskTitle.trim()
            ? raw.taskTitle.trim()
            : null,
        updatedAt,
      });
    }
  }

  return [...byUser.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function buildPayloadKey(p: WorkPresencePayload): string {
  return JSON.stringify([
    p.userId,
    p.name,
    p.avatarUrl ?? '',
    p.scopeKind,
    p.scopeId,
    p.scopeLabel ?? '',
    p.taskId ?? '',
    p.taskTitle ?? '',
  ]);
}

/**
 * Free-Tier-safe Realtime Presence channel:
 * - zero DB queries / zero storage writes (in-memory WebSocket presence only)
 * - deduplicates identical payloads so re-renders never emit extra messages
 * - pauses tracking when the tab is hidden and re-tracks on visibility restore
 */
export function createWorkPresenceChannel(options: {
  roomOwnerId: string;
  currentUserId: string;
  onSync: (peers: WorkPresenceMember[]) => void;
}): WorkPresenceHandle {
  const { roomOwnerId, currentUserId, onSync } = options;
  if (!isSupabaseConfigured() || !roomOwnerId || !currentUserId) {
    return { update: () => {}, dispose: () => {} };
  }

  let disposed = false;
  let subscribed = false;
  let lastKey = '';
  let latestPayload: WorkPresencePayload | null = null;

  const channel = supabase.channel(`presence:work:${roomOwnerId}`, {
    config: { presence: { key: currentUserId } },
  });

  const emitTrackIfAllowed = (payload: WorkPresencePayload, force = false) => {
    if (disposed || !subscribed) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    const key = buildPayloadKey(payload);
    if (!force && key === lastKey) return;
    lastKey = key;
    const full: WorkPresenceMember = {
      ...payload,
      updatedAt: new Date().toISOString(),
    };
    void channel.track(full).catch(() => {
      // ignore transient socket errors
    });
  };

  channel.on('presence', { event: 'sync' }, () => {
    if (disposed) return;
    const raw = channel.presenceState() as Record<string, unknown[]>;
    onSync(flattenWorkPresenceState(raw, currentUserId));
  });

  channel.subscribe((status) => {
    if (disposed) return;
    if (status === 'SUBSCRIBED') {
      subscribed = true;
      if (latestPayload) emitTrackIfAllowed(latestPayload, true);
    } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
      subscribed = false;
    }
  });

  const handleVisibility = () => {
    if (disposed) return;
    if (document.hidden) {
      lastKey = '';
      if (subscribed) {
        void channel.untrack().catch(() => {
          // ignore
        });
      }
    } else if (latestPayload) {
      emitTrackIfAllowed(latestPayload, true);
    }
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibility);
  }

  return {
    update(payload: WorkPresencePayload) {
      latestPayload = payload;
      emitTrackIfAllowed(payload);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
      if (subscribed) {
        void channel.untrack().catch(() => {
          // ignore
        });
      }
      void supabase.removeChannel(channel);
    },
  };
}
