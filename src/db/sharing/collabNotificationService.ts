import { supabase, isSupabaseConfigured } from '../../lib/supabase';

export type CollabNotificationTier = 'urgent' | 'milestone' | 'ambient';

export type CollabEntityType = 'shopping' | 'inventory' | 'task' | 'recipe' | 'share' | 'plan';

export type CollabEventKind =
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
  | 'share_revoked'
  | 'plan_share_invited'
  | 'plan_milestone_completed'
  | 'plan_checkin_added'
  | 'plan_encouragement';

export interface CollabEventInput {
  actorUserId: string;
  actorName: string;
  kind: CollabEventKind;
  title: string;
  detail: string;
  roomOwnerId?: string;
  roomOwnerName?: string;
  entityType?: CollabEntityType;
  entityId?: string;
  targetRoute?: string;
  priority?: 'urgent' | 'normal';
  isOutOfStock?: boolean;
  itemName?: string;
  locationName?: string;
  grantId?: string;
  goalPlanId?: string | null;
}

/**
 * Shared 3-tier notification classifier used by both Home and Plans sharing:
 * - 'urgent': needs action or attention (invites, revoked/changed permissions, assigned tasks, out-of-stock, urgent shopping)
 * - 'milestone': meaningful progress (accepted invite, completed task/milestone, plan encouragement, shopping bought/stocked)
 * - 'ambient': quiet routine activity
 */
export function classifyCollabEventTier(
  event: Pick<CollabEventInput, 'kind' | 'detail' | 'priority' | 'isOutOfStock'>
): CollabNotificationTier {
  switch (event.kind) {
    case 'share_invited':
    case 'share_revoked':
    case 'share_permission_changed':
    case 'task_assigned':
    case 'plan_share_invited':
      return 'urgent';
    case 'inventory_updated':
      return event.isOutOfStock === true || event.detail.includes('نفاد') ? 'urgent' : 'ambient';
    case 'shopping_added':
      return event.priority === 'urgent' ? 'urgent' : 'ambient';
    case 'share_responded':
    case 'task_toggled':
    case 'shopping_bought':
    case 'shopping_stocked':
    case 'plan_milestone_completed':
    case 'plan_checkin_added':
    case 'plan_encouragement':
      return 'milestone';
    case 'inventory_added':
    case 'shopping_deleted':
    case 'recipe_saved':
    default:
      return 'ambient';
  }
}

/**
 * Best-effort cloud persistence for collaborative notifications.
 * Passes `goalPlanId` inside `p_payload` so the server isolates plan notifications
 * strictly to partners who share the same `goal_plan_id`.
 */
export function emitCloudCollabNotification(
  event: CollabEventInput,
  targetRoomOwnerId?: string | null,
  groupKey?: string | null
): void {
  if (!isSupabaseConfigured()) return;
  const resolvedRoomOwnerId = targetRoomOwnerId ?? event.roomOwnerId ?? event.actorUserId;
  if (!resolvedRoomOwnerId) return;

  const tier = classifyCollabEventTier(event);
  void Promise.resolve(
    supabase.rpc('emit_collab_notification', {
      p_room_owner_id: resolvedRoomOwnerId,
      p_event_kind: event.kind,
      p_tier: tier,
      p_title: event.title,
      p_detail: event.detail,
      p_entity_type: event.entityType ?? null,
      p_entity_id: event.entityId ?? null,
      p_group_key: groupKey ?? null,
      p_payload: {
        actorName: event.actorName,
        roomOwnerName: event.roomOwnerName ?? null,
        targetRoute: event.targetRoute ?? null,
        priority: event.priority ?? null,
        isOutOfStock: Boolean(event.isOutOfStock),
        itemName: event.itemName ?? null,
        locationName: event.locationName ?? null,
        grantId: event.grantId ?? null,
        goalPlanId: event.goalPlanId ?? null,
      },
    })
  ).catch(() => {
    /* graceful fallback when offline or migration not yet deployed */
  });
}

export function sendPlanEncouragement(params: {
  ownerUserId: string;
  actorUserId: string;
  actorName: string;
  goalPlanId: string;
  planTitle: string;
  message?: string;
}): void {
  const detail =
    params.message?.trim() ||
    `أرسل لك ${params.actorName || 'شريكك'} تشجيعاً على متابعة «${params.planTitle}».`;
  emitCloudCollabNotification(
    {
      actorUserId: params.actorUserId,
      actorName: params.actorName || 'شريك الالتزام',
      roomOwnerId: params.ownerUserId,
      kind: 'plan_encouragement',
      title: 'دفعة تشجيع لهدفك',
      detail,
      entityType: 'plan',
      entityId: params.goalPlanId,
      goalPlanId: params.goalPlanId,
      targetRoute: `/plans/roadmap/${params.goalPlanId}`,
      itemName: params.planTitle,
    },
    params.ownerUserId
  );
}
