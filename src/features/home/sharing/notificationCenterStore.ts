import { CURRENT_WORKSPACE } from '../../../db/workspaceScope';
import type {
  CloudCollabNotificationRow,
  HomeCollabEvent,
  HomeCollabEventKind,
} from './homeRealtimeService';

export type NotificationTier = 'urgent' | 'milestone' | 'ambient';

export interface StoredNotification {
  id: string;
  actorUserId: string;
  actorName: string;
  kind: HomeCollabEventKind;
  tier: NotificationTier;
  title: string;
  detail: string;
  at: string;
  read: boolean;
  pinned?: boolean;
  // Structured metadata for smart batching, deep-linking & inline actions
  roomOwnerId?: string;
  roomOwnerName?: string;
  entityType?: 'shopping' | 'inventory' | 'task' | 'recipe' | 'share';
  entityId?: string;
  targetRoute?: string;
  priority?: 'urgent' | 'normal';
  isOutOfStock?: boolean;
  itemName?: string;
  grantId?: string;
  groupedItems?: string[];
  groupedCount?: number;
}

const URGENT_RETENTION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const MILESTONE_RETENTION_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const AMBIENT_RETENTION_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_IMPORTANT = 60;
const MAX_AMBIENT = 35;
const COALESCE_WINDOW_MS = 5 * 60 * 1000; // 5 minutes smart batching window

const storageKey = () => `lifeos_home_notifications_v2_${CURRENT_WORKSPACE}`;
const legacyStorageKey = () => `lifeos_home_notifications_v1_${CURRENT_WORKSPACE}`;
const quietModeKey = () => `lifeos_home_notif_quiet_v1_${CURRENT_WORKSPACE}`;

const listeners = new Set<() => void>();
function notifyListeners() {
  for (const fn of listeners) fn();
}

export function subscribeNotifications(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function isNotificationQuietMode(): boolean {
  try {
    return localStorage.getItem(quietModeKey()) === '1';
  } catch {
    return false;
  }
}

export function setNotificationQuietMode(muted: boolean): void {
  try {
    localStorage.setItem(quietModeKey(), muted ? '1' : '0');
  } catch {
    /* ignore */
  }
  notifyListeners();
}

/**
 * Classifies an event into 3 smart tiers using structured metadata first:
 * - 'urgent': needs attention or action (invites, revoked/changed permissions, assigned tasks, out-of-stock, urgent shopping)
 * - 'milestone': meaningful updates worth knowing (accepted invite, task completed, shopping bought/stocked)
 * - 'ambient': routine quiet activity (normal +/- tweaks, normal shopping add/delete, recipe edits)
 */
export function classifyNotificationTier(
  event: Pick<HomeCollabEvent, 'kind' | 'detail' | 'priority' | 'isOutOfStock'>
): NotificationTier {
  switch (event.kind) {
    case 'share_invited':
    case 'share_revoked':
    case 'share_permission_changed':
    case 'task_assigned':
      return 'urgent';
    case 'inventory_updated':
      return event.isOutOfStock === true || event.detail.includes('نفاد') ? 'urgent' : 'ambient';
    case 'shopping_added':
      return event.priority === 'urgent' ? 'urgent' : 'ambient';
    case 'share_responded':
    case 'task_toggled':
    case 'shopping_bought':
    case 'shopping_stocked':
      return 'milestone';
    case 'inventory_added':
    case 'shopping_deleted':
    case 'recipe_saved':
    default:
      return 'ambient';
  }
}

function normalizeLegacyTier(tier: string | undefined): NotificationTier {
  if (tier === 'urgent' || tier === 'milestone' || tier === 'ambient') return tier;
  if (tier === 'important') return 'milestone';
  return 'ambient';
}

function extractItemName(event: Pick<HomeCollabEvent, 'itemName' | 'detail'>): string | undefined {
  if (event.itemName && event.itemName.trim()) return event.itemName.trim();
  const quoted = event.detail.split('«')[1]?.split('»')[0]?.trim();
  return quoted || undefined;
}

function defaultRouteForKind(kind: HomeCollabEventKind): string {
  switch (kind) {
    case 'shopping_added':
    case 'shopping_bought':
    case 'shopping_stocked':
    case 'shopping_deleted':
      return '/home/shopping';
    case 'inventory_added':
    case 'inventory_updated':
      return '/home/inventory';
    case 'recipe_saved':
      return '/home/recipes';
    case 'task_toggled':
    case 'task_assigned':
      return '/home/tasks';
    case 'share_invited':
    case 'share_responded':
    case 'share_permission_changed':
    case 'share_revoked':
      return '/home/sharing';
  }
}

function formatBatchedDetail(
  kind: HomeCollabEventKind,
  items: string[],
  count: number,
  fallbackDetail: string
): string {
  if (count <= 1) return fallbackDetail;
  const preview = items.slice(0, 3).join('، ');
  const extra = items.length > 3 ? ` و${items.length - 3} آخر` : '';
  const listSuffix = preview ? ` (${preview}${extra})` : '';
  switch (kind) {
    case 'shopping_bought':
      return `اشترى ${count} أصناف${listSuffix} ✓`;
    case 'shopping_added':
      return `أضاف ${count} أصناف للمشتريات${listSuffix}`;
    case 'inventory_updated':
      return `حدّث كميات ${count} أصناف في الخزين${listSuffix}`;
    default:
      return fallbackDetail;
  }
}

function prune(items: StoredNotification[]): StoredNotification[] {
  const now = Date.now();
  const kept = items
    .map(item => ({
      ...item,
      tier: normalizeLegacyTier(item.tier as string),
    }))
    .filter(item => {
      if (item.pinned) return true;
      const ts = Date.parse(item.at);
      if (!Number.isFinite(ts)) return false;
      const maxAge =
        item.tier === 'urgent'
          ? URGENT_RETENTION_MS
          : item.tier === 'milestone'
            ? MILESTONE_RETENTION_MS
            : AMBIENT_RETENTION_MS;
      return now - ts <= maxAge;
    });

  const important = kept
    .filter(i => i.tier !== 'ambient' || i.pinned)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, MAX_IMPORTANT);
  const ambient = kept
    .filter(i => i.tier === 'ambient' && !i.pinned)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, MAX_AMBIENT);
  return [...important, ...ambient].sort((a, b) => b.at.localeCompare(a.at));
}

export function loadNotifications(): StoredNotification[] {
  try {
    const raw = localStorage.getItem(storageKey()) ?? localStorage.getItem(legacyStorageKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return prune(parsed as StoredNotification[]);
  } catch {
    return [];
  }
}

function saveNotifications(items: StoredNotification[]): StoredNotification[] {
  const pruned = prune(items);
  try {
    localStorage.setItem(storageKey(), JSON.stringify(pruned));
  } catch {
    /* ignore quota errors */
  }
  notifyListeners();
  return pruned;
}

/**
 * Pure helper to determine whether a popup toast should be shown for a notification.
 * - ambient: NEVER shows a popup toast.
 * - urgent: shows toast unless quiet mode is enabled.
 * - milestone: shows gentle toast when quiet mode is off.
 */
export function shouldShowPopupToast(
  notification: Pick<StoredNotification, 'tier'>,
  quietMode = isNotificationQuietMode()
): boolean {
  if (notification.tier === 'ambient') return false;
  if (quietMode) return false;
  return true;
}

/**
 * Counts ONLY actionable unread notifications (urgent + milestone).
 * Routine ambient activity never inflates the red bell badge.
 */
export function getActionableUnreadCount(items: StoredNotification[]): number {
  return items.filter(i => !i.read && (i.tier === 'urgent' || i.tier === 'milestone' || i.pinned)).length;
}

/**
 * Pure core function for inserting & smart-batching a collab event into a notification list.
 * Exported for unit testing.
 */
export function applyCollabEventToNotifications(
  current: StoredNotification[],
  event: HomeCollabEvent
): { nextList: StoredNotification[]; entry: StoredNotification; coalesced: boolean } {
  const existing = current.find(item => item.id === event.id);
  if (existing) {
    return { nextList: current, entry: existing, coalesced: false };
  }

  const tier = classifyNotificationTier(event);
  const itemName = extractItemName(event);
  const roomKey = event.roomOwnerId ?? '';
  const entry: StoredNotification = {
    id: event.id,
    actorUserId: event.actorUserId,
    actorName: event.actorName,
    kind: event.kind,
    tier,
    title: event.title,
    detail: event.detail,
    at: event.at,
    read: false,
    roomOwnerId: event.roomOwnerId,
    roomOwnerName: event.roomOwnerName,
    entityType: event.entityType,
    entityId: event.entityId,
    targetRoute: event.targetRoute ?? defaultRouteForKind(event.kind),
    priority: event.priority,
    isOutOfStock: event.isOutOfStock,
    itemName,
    grantId: event.grantId,
    groupedItems: itemName ? [itemName] : [],
    groupedCount: 1,
  };

  // Smart batching window (5 min) for shopping_bought (milestone), normal shopping_added (ambient), and routine inventory_updated (ambient)
  const canCoalesce =
    event.kind === 'shopping_bought' ||
    (event.kind === 'shopping_added' && tier === 'ambient') ||
    (event.kind === 'inventory_updated' && tier === 'ambient');

  if (canCoalesce) {
    const evTime = Date.parse(event.at);
    const idx = current.findIndex(
      item =>
        item.kind === event.kind &&
        item.tier === tier &&
        item.actorUserId === event.actorUserId &&
        (item.roomOwnerId ?? '') === roomKey &&
        Math.abs(evTime - Date.parse(item.at)) <= COALESCE_WINDOW_MS
    );

    if (idx >= 0) {
      const prev = current[idx];
      const prevItems = prev.groupedItems?.length
        ? prev.groupedItems
        : prev.itemName
          ? [prev.itemName]
          : [];
      const mergedItems = itemName && !prevItems.includes(itemName) ? [...prevItems, itemName] : prevItems;
      const isSameSingleInventoryItem =
        event.kind === 'inventory_updated' &&
        Boolean(itemName) &&
        mergedItems.length === 1 &&
        prevItems.length === 1 &&
        prevItems[0] === itemName;
      const nextCount = isSameSingleInventoryItem ? 1 : (prev.groupedCount ?? 1) + 1;

      const merged: StoredNotification = {
        ...entry,
        id: prev.id, // keep stable id so AntD toast updates cleanly in place
        pinned: prev.pinned,
        groupedItems: mergedItems,
        groupedCount: nextCount,
        detail: isSameSingleInventoryItem
          ? event.detail
          : formatBatchedDetail(event.kind, mergedItems, nextCount, event.detail),
      };
      const copy = [...current];
      copy[idx] = merged;
      copy.sort((a, b) => b.at.localeCompare(a.at));
      return { nextList: copy, entry: merged, coalesced: true };
    }
  }

  return { nextList: [entry, ...current], entry, coalesced: false };
}

export function pushCollabNotification(event: HomeCollabEvent): {
  list: StoredNotification[];
  entry: StoredNotification;
  coalesced: boolean;
} {
  const current = loadNotifications();
  const res = applyCollabEventToNotifications(current, event);
  if (res.nextList !== current) {
    return { list: saveNotifications(res.nextList), entry: res.entry, coalesced: res.coalesced };
  }
  return { list: current, entry: res.entry, coalesced: false };
}

export function mergeCloudNotifications(rows: CloudCollabNotificationRow[]): StoredNotification[] {
  if (!rows.length) return loadNotifications();
  const current = loadNotifications();
  const byId = new Map<string, StoredNotification>();
  for (const item of current) byId.set(item.id, item);

  for (const row of rows) {
    const existing = byId.get(row.id);
    const normalized: StoredNotification = {
      id: row.id,
      actorUserId: row.actorUserId || existing?.actorUserId || '',
      actorName: row.actorName || existing?.actorName || 'عضو',
      kind: row.kind,
      tier: normalizeLegacyTier(row.tier),
      title: row.title,
      detail: row.detail,
      at: row.at,
      read: existing ? existing.read || row.read : Boolean(row.read),
      pinned: existing?.pinned ?? Boolean(row.pinned),
      roomOwnerId: row.roomOwnerId ?? existing?.roomOwnerId,
      roomOwnerName: row.roomOwnerName ?? existing?.roomOwnerName ?? undefined,
      entityType: row.entityType ?? existing?.entityType ?? undefined,
      entityId: row.entityId ?? existing?.entityId ?? undefined,
      targetRoute: row.targetRoute ?? existing?.targetRoute ?? defaultRouteForKind(row.kind),
      priority: row.priority ?? existing?.priority ?? undefined,
      isOutOfStock: row.isOutOfStock ?? existing?.isOutOfStock,
      itemName: row.itemName ?? existing?.itemName ?? undefined,
      grantId: row.grantId ?? existing?.grantId ?? undefined,
      groupedItems: row.groupedItems?.length ? row.groupedItems : existing?.groupedItems,
      groupedCount: row.groupedCount ?? existing?.groupedCount,
    };
    byId.set(row.id, normalized);
  }

  return saveNotifications([...byId.values()]);
}

export function markNotificationRead(id: string): void {
  const current = loadNotifications();
  let changed = false;
  const next = current.map(i => {
    if (i.id === id && !i.read) {
      changed = true;
      return { ...i, read: true };
    }
    return i;
  });
  if (changed) saveNotifications(next);
}

export function markAllNotificationsRead(tierFilter?: 'important' | 'ambient'): void {
  const current = loadNotifications();
  let changed = false;
  const next = current.map(i => {
    const matches =
      !tierFilter ||
      (tierFilter === 'important' ? i.tier !== 'ambient' || i.pinned : i.tier === 'ambient' && !i.pinned);
    if (matches && !i.read) {
      changed = true;
      return { ...i, read: true };
    }
    return i;
  });
  if (changed) saveNotifications(next);
}

export function togglePinNotification(id: string): void {
  const current = loadNotifications();
  saveNotifications(
    current.map(i =>
      i.id === id
        ? { ...i, pinned: !i.pinned, tier: !i.pinned && i.tier === 'ambient' ? 'milestone' : i.tier }
        : i
    )
  );
}

export function dismissNotification(id: string): void {
  const current = loadNotifications();
  saveNotifications(current.filter(i => i.id !== id));
}

export function clearActivityNotifications(): void {
  const current = loadNotifications();
  saveNotifications(current.filter(i => i.tier !== 'ambient' || i.pinned));
}
