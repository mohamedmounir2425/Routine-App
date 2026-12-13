import { CURRENT_WORKSPACE } from '../../../db/workspaceScope';
import type { HomeCollabEvent, HomeCollabEventKind } from './homeRealtimeService';

export type NotificationTier = 'important' | 'activity';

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
}

const IMPORTANT_RETENTION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const ACTIVITY_RETENTION_MS = 24 * 60 * 60 * 1000; // 24 hours (auto-clears routine noise)
const MAX_IMPORTANT = 50;
const MAX_ACTIVITY = 30;
const COALESCE_WINDOW_MS = 3 * 60 * 1000; // 3 minutes: merge rapid +/- edits on same item

const storageKey = () => `lifeos_home_notifications_v1_${CURRENT_WORKSPACE}`;

const listeners = new Set<() => void>();
function notifyListeners() {
  for (const fn of listeners) fn();
}

export function subscribeNotifications(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Classifies an event into 'important' (kept in history up to 30d)
 * vs 'activity' (routine +/- or shopping checkoffs, auto-cleared after 24h).
 */
export function classifyNotificationTier(event: Pick<HomeCollabEvent, 'kind' | 'detail'>): NotificationTier {
  switch (event.kind) {
    case 'share_invited':
    case 'share_responded':
    case 'task_toggled':
    case 'shopping_deleted':
      return 'important';
    case 'inventory_updated':
      // Marking an item as out-of-stock is important; routine +/- tweaks are ephemeral activity
      return event.detail.includes('نفاد') ? 'important' : 'activity';
    default:
      return 'activity';
  }
}

function prune(items: StoredNotification[]): StoredNotification[] {
  const now = Date.now();
  const kept = items.filter(item => {
    if (item.pinned) return true;
    const ts = Date.parse(item.at);
    if (!Number.isFinite(ts)) return false;
    const maxAge = item.tier === 'important' ? IMPORTANT_RETENTION_MS : ACTIVITY_RETENTION_MS;
    return now - ts <= maxAge;
  });

  const important = kept.filter(i => i.tier === 'important' || i.pinned).slice(0, MAX_IMPORTANT);
  const activity = kept.filter(i => i.tier === 'activity' && !i.pinned).slice(0, MAX_ACTIVITY);
  return [...important, ...activity].sort((a, b) => b.at.localeCompare(a.at));
}

export function loadNotifications(): StoredNotification[] {
  try {
    const raw = localStorage.getItem(storageKey());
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

export function pushCollabNotification(event: HomeCollabEvent): StoredNotification[] {
  const current = loadNotifications();
  if (current.some(item => item.id === event.id)) return current;

  const tier = classifyNotificationTier(event);
  const next: StoredNotification = {
    id: event.id,
    actorUserId: event.actorUserId,
    actorName: event.actorName,
    kind: event.kind,
    tier,
    title: event.title,
    detail: event.detail,
    at: event.at,
    read: false,
  };

  // Smart coalescing: merge rapid ephemeral inventory_updated events by the same actor within 3 min
  if (tier === 'activity' && event.kind === 'inventory_updated') {
    const evTime = Date.parse(event.at);
    const idx = current.findIndex(
      item =>
        item.tier === 'activity' &&
        item.kind === 'inventory_updated' &&
        item.actorUserId === event.actorUserId &&
        Math.abs(evTime - Date.parse(item.at)) <= COALESCE_WINDOW_MS &&
        item.detail.split('«')[1]?.split('»')[0] === event.detail.split('«')[1]?.split('»')[0]
    );
    if (idx >= 0) {
      const copy = [...current];
      copy[idx] = next;
      return saveNotifications(copy);
    }
  }

  return saveNotifications([next, ...current]);
}

export function markAllNotificationsRead(): void {
  const current = loadNotifications();
  if (!current.some(i => !i.read)) return;
  saveNotifications(current.map(i => ({ ...i, read: true })));
}

export function togglePinNotification(id: string): void {
  const current = loadNotifications();
  saveNotifications(
    current.map(i =>
      i.id === id
        ? { ...i, pinned: !i.pinned, tier: !i.pinned ? 'important' : i.tier }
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
  saveNotifications(current.filter(i => i.tier === 'important' || i.pinned));
}
