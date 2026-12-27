import { supabase, isSupabaseConfigured } from '../../../lib/supabase';
import { db } from '../../../db/database';
import { emitCloudCollabNotification } from '../../../db/sharing/collabNotificationService';
import type {
  ShareGrant,
  SharePermission,
  ShareSectionScope,
  ShareStatus,
} from '../../../db/sharing/shareModel';
import type { GoalPlan, LifeTask, PlanCategory, PlanMilestone } from '../../../types';

export interface CheerPreset {
  id: 'applause' | 'step' | 'dua';
  label: string;
  message: string;
}

export const CHEER_PRESETS: readonly CheerPreset[] = [
  {
    id: 'applause',
    label: 'عاش، كمّل!',
    message: 'عاش! استمرارك ملهِم، كمّل على نفس الإيقاع.',
  },
  {
    id: 'step',
    label: 'خطوة اليوم؟',
    message: 'فكّرك بخطوة صغيرة النهارده — حتى 10 دقائق تفرق!',
  },
  {
    id: 'dua',
    label: 'ربنا يوفقك',
    message: 'ربنا يوفقك ويثبّتك ويبارك في وقتك.',
  },
];

export interface PlanCollabNotification {
  id: string;
  actorUserId: string;
  actorName: string;
  roomOwnerId: string;
  roomOwnerName?: string | null;
  kind: string;
  tier: 'urgent' | 'milestone' | 'ambient';
  entityType?: string | null;
  entityId?: string | null;
  targetRoute?: string | null;
  itemName?: string | null;
  grantId?: string | null;
  title: string;
  detail: string;
  at: string;
  read: boolean;
  pinned?: boolean;
}

export interface SharedPartnerPlan {
  grant: ShareGrant;
  ownerName: string;
  plan: GoalPlan;
  milestones: PlanMilestone[];
  tasks: LifeTask[];
  progress: number;
  latestCompletedMilestone: PlanMilestone | null;
}

function mapGrantRow(row: Record<string, unknown>): ShareGrant {
  return {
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
  };
}

export async function fetchPlanParticipantProfiles(): Promise<Record<string, string>> {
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

export async function fetchIncomingPlanGrants(currentUserId: string): Promise<ShareGrant[]> {
  if (!isSupabaseConfigured() || !currentUserId) return [];
  try {
    try {
      await supabase.rpc('claim_pending_share_grants');
    } catch {
      /* ignore claim error if offline or unverified */
    }
    const { data, error } = await supabase
      .from('share_grants')
      .select('*')
      .eq('shared_with_user_id', currentUserId)
      .neq('invited_by_user_id', currentUserId)
      .not('goal_plan_id', 'is', null)
      .order('invited_at', { ascending: false });
    if (error || !Array.isArray(data)) return [];
    return (data as Record<string, unknown>[]).map(mapGrantRow);
  } catch {
    return [];
  }
}

export async function fetchOutgoingPlanGrants(currentUserId: string): Promise<ShareGrant[]> {
  if (!currentUserId || currentUserId === 'guest') return [];
  try {
    const all = await db.shareGrants.toArray();
    return all
      .filter(
        (g) =>
          Boolean(g.goalPlanId) &&
          g.invitedByUserId === currentUserId &&
          (g.status === 'pending' || g.status === 'accepted')
      )
      .sort((a, b) => b.invitedAt.localeCompare(a.invitedAt));
  } catch {
    return [];
  }
}

export async function respondToPlanInviteCloud(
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

export async function fetchAcceptedPartnerPlans(
  grants: ShareGrant[],
  profiles: Record<string, string>
): Promise<SharedPartnerPlan[]> {
  if (!isSupabaseConfigured()) return [];
  const accepted = grants.filter((g) => g.status === 'accepted' && Boolean(g.goalPlanId));
  if (accepted.length === 0) return [];

  const planIds = Array.from(new Set(accepted.map((g) => g.goalPlanId as string)));
  try {
    const [plansRes, msRes, tasksRes] = await Promise.all([
      supabase.from('plans').select('*').in('id', planIds),
      supabase.from('plan_milestones').select('*').in('plan_id', planIds).order('order', { ascending: true }),
      supabase.from('life_tasks').select('*').in('plan_id', planIds),
    ]);

    if (plansRes.error || !Array.isArray(plansRes.data)) return [];

    const planRows = plansRes.data as Record<string, unknown>[];
    const msRows = Array.isArray(msRes.data) ? (msRes.data as Record<string, unknown>[]) : [];
    const taskRows = Array.isArray(tasksRes.data) ? (tasksRes.data as Record<string, unknown>[]) : [];

    const results: SharedPartnerPlan[] = [];
    for (const grant of accepted) {
      const pRow = planRows.find((r) => String(r.id) === grant.goalPlanId);
      if (!pRow) continue;

      const plan: GoalPlan = {
        id: String(pRow.id),
        title: String(pRow.title ?? 'خطة مشتركة'),
        category: (pRow.category as PlanCategory) || 'personal',
        description: pRow.description ? String(pRow.description) : undefined,
        targetDate: pRow.target_date ? String(pRow.target_date) : undefined,
        status: (pRow.status as GoalPlan['status']) || 'active',
        color: pRow.color ? String(pRow.color) : undefined,
        icon: pRow.icon ? String(pRow.icon) : undefined,
        createdAt: String(pRow.created_at ?? new Date().toISOString()),
        updatedAt: String(pRow.updated_at ?? pRow.created_at ?? new Date().toISOString()),
      };

      const milestones: PlanMilestone[] = msRows
        .filter((m) => String(m.plan_id) === plan.id)
        .map((m) => ({
          id: String(m.id),
          planId: String(m.plan_id),
          title: String(m.title ?? ''),
          order: Number(m.order ?? 0),
          isCompleted: Boolean(m.is_completed),
          targetDate: m.target_date ? String(m.target_date) : undefined,
          completedAt: m.completed_at ? String(m.completed_at) : undefined,
        }))
        .sort((a, b) => a.order - b.order);

      const tasks: LifeTask[] = taskRows
        .filter((t) => String(t.plan_id) === plan.id)
        .map((t) => ({
          id: String(t.id),
          spaceId: (t.space_id as LifeTask['spaceId']) || 'plans',
          planId: plan.id,
          milestoneId: t.milestone_id ? String(t.milestone_id) : undefined,
          sourceType: 'plan',
          title: String(t.title ?? ''),
          priority: (t.priority as LifeTask['priority']) || 'medium',
          dueDate: t.due_date ? String(t.due_date) : undefined,
          isCompleted: Boolean(t.is_completed),
          completedAt: t.completed_at ? String(t.completed_at) : undefined,
          status: t.status as LifeTask['status'] | undefined,
          actualMinutes: typeof t.actual_minutes === 'number' ? t.actual_minutes : undefined,
          createdAt: String(t.created_at ?? new Date().toISOString()),
          updatedAt: t.updated_at ? String(t.updated_at) : undefined,
        }));

      let progress = 0;
      if (milestones.length > 0) {
        const doneCount = milestones.filter((m) => m.isCompleted).length;
        progress = Math.round((doneCount / milestones.length) * 100);
      } else if (tasks.length > 0) {
        const doneTasks = tasks.filter((t) => t.isCompleted).length;
        progress = Math.round((doneTasks / tasks.length) * 100);
      }

      const completedMs = milestones
        .filter((m) => m.isCompleted)
        .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));

      results.push({
        grant,
        ownerName: profiles[grant.invitedByUserId] || grant.partnerDisplayName || 'شريك الالتزام',
        plan,
        milestones,
        tasks,
        progress,
        latestCompletedMilestone: completedMs[0] ?? null,
      });
    }

    return results;
  } catch {
    return [];
  }
}

export async function toggleSharedMilestoneCloud(
  ms: PlanMilestone
): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  try {
    const nextDone = !ms.isCompleted;
    const { error } = await supabase
      .from('plan_milestones')
      .update({
        is_completed: nextDone,
        completed_at: nextDone ? new Date().toISOString() : null,
      })
      .eq('id', ms.id);
    return !error;
  } catch {
    return false;
  }
}

export async function addSharedMilestoneCloud(
  ownerUserId: string,
  planId: string,
  title: string,
  order: number
): Promise<boolean> {
  if (!isSupabaseConfigured() || !ownerUserId || !planId || !title.trim()) return false;
  try {
    const id = `ms_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const { error } = await supabase.from('plan_milestones').insert({
      id,
      user_id: ownerUserId,
      plan_id: planId,
      title: title.trim(),
      order,
      is_completed: false,
      target_date: null,
      completed_at: null,
    });
    return !error;
  } catch {
    return false;
  }
}

export async function fetchPlanCloudNotifications(limit = 40): Promise<PlanCollabNotification[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const { data, error } = await supabase.rpc('read_collab_notifications', { p_limit: limit });
    if (error || !Array.isArray(data)) return [];
    return (data as Record<string, unknown>[])
      .filter((row) => {
        const entityType = String(row.entityType ?? '');
        const kind = String(row.kind ?? '');
        return entityType === 'plan' || kind.startsWith('plan_');
      })
      .map((row) => ({
        id: String(row.id),
        actorUserId: String(row.actorUserId ?? ''),
        actorName: String(row.actorName ?? 'شريك'),
        roomOwnerId: String(row.roomOwnerId ?? ''),
        roomOwnerName: row.roomOwnerName ? String(row.roomOwnerName) : null,
        kind: String(row.kind ?? ''),
        tier: (row.tier as PlanCollabNotification['tier']) || 'milestone',
        entityType: row.entityType ? String(row.entityType) : null,
        entityId: row.entityId ? String(row.entityId) : null,
        targetRoute: row.targetRoute ? String(row.targetRoute) : null,
        itemName: row.itemName ? String(row.itemName) : null,
        grantId: row.grantId ? String(row.grantId) : null,
        title: String(row.title ?? ''),
        detail: String(row.detail ?? ''),
        at: String(row.at ?? new Date().toISOString()),
        read: Boolean(row.read),
        pinned: Boolean(row.pinned),
      }));
  } catch {
    return [];
  }
}

export async function markPlanCloudNotificationsRead(ids?: string[]): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    const uuidOnly = ids?.filter((id) =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
    );
    if (ids && (!uuidOnly || uuidOnly.length === 0)) return;
    await supabase.rpc('mark_collab_notifications_read', {
      p_ids: uuidOnly && uuidOnly.length > 0 ? uuidOnly : null,
    });
  } catch {
    /* ignore */
  }
}

export function notifyPlanMilestoneCompleted(params: {
  roomOwnerId: string;
  actorUserId: string;
  actorName: string;
  goalPlanId: string;
  planTitle: string;
  milestoneTitle: string;
}): void {
  emitCloudCollabNotification(
    {
      actorUserId: params.actorUserId,
      actorName: params.actorName || 'شريك الالتزام',
      roomOwnerId: params.roomOwnerId,
      kind: 'plan_milestone_completed',
      title: 'تقدّم جديد في الهدف',
      detail: `أنجز ${params.actorName || 'شريكك'} محطة «${params.milestoneTitle}» في «${params.planTitle}».`,
      entityType: 'plan',
      entityId: params.goalPlanId,
      goalPlanId: params.goalPlanId,
      targetRoute: `/plans/roadmap/${params.goalPlanId}`,
      itemName: params.planTitle,
    },
    params.roomOwnerId
  );
}

export function subscribePlansSharingRealtime(
  userId: string,
  onChange: () => void
): () => void {
  if (!isSupabaseConfigured() || !userId) return () => {};

  let disposed = false;
  const channel = supabase.channel(`plans-collab:${userId}`);

  channel.on(
    'postgres_changes',
    { event: '*', schema: 'public', table: 'share_grants' },
    () => {
      if (!disposed) onChange();
    }
  );
  channel.on(
    'postgres_changes',
    { event: '*', schema: 'public', table: 'collab_notifications' },
    () => {
      if (!disposed) onChange();
    }
  );

  channel.subscribe();

  return () => {
    disposed = true;
    void supabase.removeChannel(channel);
  };
}
