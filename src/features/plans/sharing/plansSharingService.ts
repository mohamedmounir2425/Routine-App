import { supabase, isSupabaseConfigured } from '../../../lib/supabase';
import { db } from '../../../db/database';
import { emitCloudCollabNotification } from '../../../db/sharing/collabNotificationService';
import type {
  ShareGrant,
  SharePermission,
  ShareSectionScope,
  ShareStatus,
} from '../../../db/sharing/shareModel';
import type {
  GoalCheckin,
  GoalHabitSignalSource,
  GoalHealthStatus,
  GoalPlan,
  GoalTarget,
  GoalTargetKind,
  LifeTask,
  PlanCategory,
  PlanHorizon,
  PlanMilestone,
} from '../../../types';
import type { TargetLiveProgress } from '../../../db/goalCrossSpaceBridge';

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
  targets: GoalTarget[];
  checkins: GoalCheckin[];
  progress: number;
  latestCompletedMilestone: PlanMilestone | null;
  latestCheckin: GoalCheckin | null;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

export function mapCloudGoalTargetRow(row: Record<string, unknown>): GoalTarget {
  return {
    id: String(row.id),
    planId: String(row.plan_id),
    title: String(row.title ?? ''),
    kind: (row.kind as GoalTargetKind) || 'number',
    startValue: Number(row.start_value ?? 0),
    currentValue: Number(row.current_value ?? 0),
    targetValue: Number(row.target_value ?? 100),
    unit: row.unit ? String(row.unit) : undefined,
    currency: row.currency ? String(row.currency) : undefined,
    linkedProjectId: row.linked_project_id ? String(row.linked_project_id) : undefined,
    linkedLearningId: row.linked_learning_id ? String(row.linked_learning_id) : undefined,
    linkedVaultId: row.linked_vault_id ? String(row.linked_vault_id) : undefined,
    habitSignalSource: row.habit_signal_source
      ? (String(row.habit_signal_source) as GoalHabitSignalSource)
      : undefined,
    habitWindowDays:
      typeof row.habit_window_days === 'number' && Number.isFinite(row.habit_window_days)
        ? row.habit_window_days
        : undefined,
    sortOrder: Number(row.sort_order ?? 0),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
  };
}

export function mapCloudGoalCheckinRow(row: Record<string, unknown>): GoalCheckin {
  const rawKind = String(row.kind ?? 'checkin');
  const kind: GoalCheckin['kind'] =
    rawKind === 'proof' || rawKind === 'focus' ? rawKind : 'checkin';
  return {
    id: String(row.id),
    planId: String(row.plan_id),
    logDate: String(row.log_date ?? ''),
    kind,
    healthStatus: row.health_status
      ? (String(row.health_status) as GoalHealthStatus)
      : undefined,
    progressPercent:
      typeof row.progress_percent === 'number' && Number.isFinite(row.progress_percent)
        ? Math.round(row.progress_percent)
        : undefined,
    stepTitle: row.step_title ? String(row.step_title) : undefined,
    note: String(row.note ?? ''),
    durationMinutes:
      typeof row.duration_minutes === 'number' && Number.isFinite(row.duration_minutes)
        ? Math.round(row.duration_minutes)
        : undefined,
    pointsAwarded:
      typeof row.points_awarded === 'number' && Number.isFinite(row.points_awarded)
        ? Math.round(row.points_awarded)
        : undefined,
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export function resolveSharedTargetProgress(target: GoalTarget): TargetLiveProgress {
  const start = Number.isFinite(target.startValue) ? Number(target.startValue) : 0;
  const current = Math.max(0, Number.isFinite(target.currentValue) ? Number(target.currentValue) : 0);
  const goal = Math.max(0, Number.isFinite(target.targetValue) ? Number(target.targetValue) : 0);
  const denom = goal - start;
  const percent =
    denom > 0
      ? clampPercent(((current - start) / denom) * 100)
      : goal > 0
        ? clampPercent((current / goal) * 100)
        : 0;

  let subtitle: string | undefined;
  if (target.kind === 'currency') {
    const cur = target.currency || 'ج.م';
    subtitle = `${Math.round(current).toLocaleString('en-US')} / ${Math.round(goal).toLocaleString('en-US')} ${cur}`;
  } else if (target.kind === 'number' && target.unit) {
    subtitle = `${current} / ${goal} ${target.unit}`;
  }

  return {
    current,
    target: goal,
    percent,
    subtitle,
  };
}

export function computeSharedPartnerProgress(
  targets: GoalTarget[],
  milestones: PlanMilestone[],
  tasks: LifeTask[]
): number {
  const measurableTargets = targets.filter(
    (t) =>
      (t.kind === 'number' || t.kind === 'currency' || t.targetValue > 0) &&
      Number.isFinite(t.targetValue) &&
      t.targetValue > 0
  );
  if (measurableTargets.length > 0) {
    const sum = measurableTargets.reduce(
      (acc, target) => acc + resolveSharedTargetProgress(target).percent,
      0
    );
    return Math.round(sum / measurableTargets.length);
  }
  if (milestones.length > 0) {
    const doneCount = milestones.filter((m) => m.isCompleted).length;
    return Math.round((doneCount / milestones.length) * 100);
  }
  if (tasks.length > 0) {
    const doneTasks = tasks.filter((t) => t.isCompleted).length;
    return Math.round((doneTasks / tasks.length) * 100);
  }
  return 0;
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
    const [plansRes, msRes, tasksRes, targetsRes, checkinsRes] = await Promise.all([
      supabase.from('plans').select('*').in('id', planIds),
      supabase.from('plan_milestones').select('*').in('plan_id', planIds).order('order', { ascending: true }),
      supabase.from('life_tasks').select('*').in('plan_id', planIds),
      supabase.from('goal_targets').select('*').in('plan_id', planIds).order('sort_order', { ascending: true }),
      supabase
        .from('goal_checkins')
        .select('*')
        .in('plan_id', planIds)
        .order('log_date', { ascending: false })
        .order('created_at', { ascending: false }),
    ]);

    if (plansRes.error || !Array.isArray(plansRes.data)) return [];

    const planRows = plansRes.data as Record<string, unknown>[];
    const msRows = Array.isArray(msRes.data) ? (msRes.data as Record<string, unknown>[]) : [];
    const taskRows = Array.isArray(tasksRes.data) ? (tasksRes.data as Record<string, unknown>[]) : [];
    const targetRows =
      !targetsRes.error && Array.isArray(targetsRes.data)
        ? (targetsRes.data as Record<string, unknown>[])
        : [];
    const checkinRows =
      !checkinsRes.error && Array.isArray(checkinsRes.data)
        ? (checkinsRes.data as Record<string, unknown>[])
        : [];

    const results: SharedPartnerPlan[] = [];
    for (const grant of accepted) {
      const pRow = planRows.find((r) => String(r.id) === grant.goalPlanId);
      if (!pRow) continue;

      const plan: GoalPlan = {
        id: String(pRow.id),
        title: String(pRow.title ?? 'خطة مشتركة'),
        category: (pRow.category as PlanCategory) || 'personal',
        description: pRow.description ? String(pRow.description) : undefined,
        startDate: pRow.start_date ? String(pRow.start_date) : undefined,
        targetDate: pRow.target_date ? String(pRow.target_date) : undefined,
        status: (pRow.status as GoalPlan['status']) || 'active',
        color: pRow.color ? String(pRow.color) : undefined,
        icon: pRow.icon ? String(pRow.icon) : undefined,
        whyStatement: pRow.why_statement ? String(pRow.why_statement) : undefined,
        horizon: pRow.horizon ? (String(pRow.horizon) as PlanHorizon) : undefined,
        cycleLabel: pRow.cycle_label ? String(pRow.cycle_label) : undefined,
        weeklyTargetMinutes:
          typeof pRow.weekly_target_minutes === 'number' && Number.isFinite(pRow.weekly_target_minutes)
            ? pRow.weekly_target_minutes
            : undefined,
        isFavorite: Boolean(pRow.is_favorite),
        isArchived: Boolean(pRow.is_archived),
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

      const targets: GoalTarget[] = targetRows
        .filter((row) => String(row.plan_id) === plan.id)
        .map(mapCloudGoalTargetRow)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt));

      const checkins: GoalCheckin[] = checkinRows
        .filter((row) => String(row.plan_id) === plan.id)
        .map(mapCloudGoalCheckinRow)
        .sort((a, b) => b.logDate.localeCompare(a.logDate) || b.createdAt.localeCompare(a.createdAt));

      const progress = computeSharedPartnerProgress(targets, milestones, tasks);

      const completedMs = milestones
        .filter((m) => m.isCompleted)
        .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));

      results.push({
        grant,
        ownerName: profiles[grant.invitedByUserId] || grant.partnerDisplayName || 'شريك الالتزام',
        plan,
        milestones,
        tasks,
        targets,
        checkins,
        progress,
        latestCompletedMilestone: completedMs[0] ?? null,
        latestCheckin: checkins[0] ?? null,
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

export async function saveSharedGoalTargetCloud(
  ownerUserId: string,
  input: Omit<GoalTarget, 'id' | 'createdAt' | 'updatedAt' | 'sortOrder'> & {
    id?: string;
    sortOrder?: number;
    createdAt?: string;
  }
): Promise<GoalTarget | null> {
  if (!isSupabaseConfigured() || !ownerUserId || !input.planId || !input.title.trim()) return null;
  try {
    const now = new Date().toISOString();
    const id = input.id || `gt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const payload = {
      id,
      user_id: ownerUserId,
      plan_id: input.planId,
      title: input.title.trim(),
      kind: input.kind,
      start_value: Number.isFinite(input.startValue) ? input.startValue : 0,
      current_value: Number.isFinite(input.currentValue) ? input.currentValue : 0,
      target_value: Number.isFinite(input.targetValue) ? input.targetValue : 100,
      unit: input.unit ?? null,
      currency: input.currency ?? null,
      linked_project_id: input.linkedProjectId ?? null,
      linked_learning_id: input.linkedLearningId ?? null,
      linked_vault_id: input.linkedVaultId ?? null,
      habit_signal_source: input.habitSignalSource ?? null,
      habit_window_days:
        typeof input.habitWindowDays === 'number' && Number.isFinite(input.habitWindowDays)
          ? input.habitWindowDays
          : null,
      sort_order: Number(input.sortOrder ?? 0),
      created_at: input.createdAt ?? now,
      updated_at: now,
    };
    const { data, error } = await supabase
      .from('goal_targets')
      .upsert(payload)
      .select('*')
      .single();
    if (error || !data) return null;
    return mapCloudGoalTargetRow(data as Record<string, unknown>);
  } catch {
    return null;
  }
}

export async function incrementSharedGoalTargetCloud(
  target: GoalTarget,
  delta: number
): Promise<GoalTarget | null> {
  if (!isSupabaseConfigured() || !Number.isFinite(delta)) return null;
  try {
    const now = new Date().toISOString();
    const nextValue = Math.max(0, Number(target.currentValue || 0) + delta);
    const { data, error } = await supabase
      .from('goal_targets')
      .update({ current_value: nextValue, updated_at: now })
      .eq('id', target.id)
      .select('*')
      .single();
    if (error || !data) return null;
    return mapCloudGoalTargetRow(data as Record<string, unknown>);
  } catch {
    return null;
  }
}

export async function deleteSharedGoalTargetCloud(targetId: string): Promise<boolean> {
  if (!isSupabaseConfigured() || !targetId) return false;
  try {
    const { error } = await supabase.from('goal_targets').delete().eq('id', targetId);
    return !error;
  } catch {
    return false;
  }
}

export async function saveSharedGoalCheckinCloud(
  ownerUserId: string,
  input: Omit<GoalCheckin, 'id' | 'createdAt'> & { id?: string; createdAt?: string }
): Promise<GoalCheckin | null> {
  if (!isSupabaseConfigured() || !ownerUserId || !input.planId) return null;
  try {
    const now = new Date().toISOString();
    const id = input.id || `gc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const payload = {
      id,
      user_id: ownerUserId,
      plan_id: input.planId,
      log_date: input.logDate,
      kind: input.kind ?? 'checkin',
      health_status: input.healthStatus ?? null,
      progress_percent:
        typeof input.progressPercent === 'number' && Number.isFinite(input.progressPercent)
          ? Math.round(input.progressPercent)
          : null,
      step_title: input.stepTitle ?? null,
      note: String(input.note ?? ''),
      duration_minutes:
        typeof input.durationMinutes === 'number' && Number.isFinite(input.durationMinutes)
          ? Math.round(input.durationMinutes)
          : null,
      points_awarded:
        typeof input.pointsAwarded === 'number' && Number.isFinite(input.pointsAwarded)
          ? Math.round(input.pointsAwarded)
          : null,
      created_at: input.createdAt ?? now,
    };
    const { data, error } = await supabase
      .from('goal_checkins')
      .insert(payload)
      .select('*')
      .single();
    if (error || !data) return null;
    return mapCloudGoalCheckinRow(data as Record<string, unknown>);
  } catch {
    return null;
  }
}

export async function deleteSharedGoalCheckinCloud(checkinId: string): Promise<boolean> {
  if (!isSupabaseConfigured() || !checkinId) return false;
  try {
    const { error } = await supabase.from('goal_checkins').delete().eq('id', checkinId);
    return !error;
  } catch {
    return false;
  }
}

export function notifyPlanCheckinAdded(params: {
  roomOwnerId: string;
  actorUserId: string;
  actorName: string;
  goalPlanId: string;
  planTitle: string;
  note: string;
}): void {
  const shortNote = params.note.trim().slice(0, 80);
  emitCloudCollabNotification(
    {
      actorUserId: params.actorUserId,
      actorName: params.actorName || 'شريك الالتزام',
      roomOwnerId: params.roomOwnerId,
      kind: 'plan_checkin_added',
      title: 'تحديث جديد في الهدف',
      detail: shortNote
        ? `أضاف ${params.actorName || 'شريكك'} تحديثاً في «${params.planTitle}»: «${shortNote}»`
        : `أضاف ${params.actorName || 'شريكك'} تحديث حالة في «${params.planTitle}».`,
      entityType: 'plan',
      entityId: params.goalPlanId,
      goalPlanId: params.goalPlanId,
      targetRoute: `/plans/roadmap/${params.goalPlanId}`,
      itemName: params.planTitle,
    },
    params.roomOwnerId
  );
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
  channel.on(
    'postgres_changes',
    { event: '*', schema: 'public', table: 'plan_milestones' },
    () => {
      if (!disposed) onChange();
    }
  );
  channel.on(
    'postgres_changes',
    { event: '*', schema: 'public', table: 'goal_targets' },
    () => {
      if (!disposed) onChange();
    }
  );
  channel.on(
    'postgres_changes',
    { event: '*', schema: 'public', table: 'goal_checkins' },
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
