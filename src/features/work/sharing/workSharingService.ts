import { supabase, isSupabaseConfigured } from '../../../lib/supabase';
import {
  projectFromCloud,
  taskFromCloud,
  taskToCloud,
  workFolderFromCloud,
  workstreamFromCloud,
} from '../../../db/cloudMappers';
import { removeTaskAttachmentFiles } from '../../../db/taskAttachmentStorage';
import type {
  ShareGrant,
  SharePermission,
  ShareSectionScope,
  ShareStatus,
} from '../../../db/sharing/shareModel';
import { normalizeShareEmail } from '../../../db/sharing/shareModel';
import type { LifeProject, LifeTask, WorkFolder, Workstream } from '../../../types';

export type WorkShareTargetKind = 'workstream' | 'folder' | 'project';

export interface WorkShareTarget {
  kind: WorkShareTargetKind;
  id: string;
  name: string;
  color?: string;
  icon?: string;
  workstreamId?: string;
  folderId?: string | null;
  isPrivate?: boolean;
}

export interface SharedWorkBundle {
  grant: ShareGrant;
  targetKind: WorkShareTargetKind;
  targetId: string;
  title: string;
  color: string;
  icon?: string;
  ownerName: string;
  workstreams: Workstream[];
  folders: WorkFolder[];
  projects: LifeProject[];
  tasks: LifeTask[];
}

export interface WorkSharingState {
  currentUserId: string | null;
  outgoingGrants: ShareGrant[];
  incomingPendingGrants: ShareGrant[];
  sharedBundles: SharedWorkBundle[];
  participantNames: Record<string, string>;
}

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
    workstreamId: row.workstream_id ? String(row.workstream_id) : null,
    folderId: row.folder_id ? String(row.folder_id) : null,
    sectionScope: (row.section_scope || 'all') as ShareSectionScope,
    permission: (row.permission || 'view') as SharePermission,
    status: (row.status || 'pending') as ShareStatus,
    invitedAt: String(row.invited_at),
    respondedAt: row.responded_at ? String(row.responded_at) : null,
    revokedAt: row.revoked_at ? String(row.revoked_at) : null,
    partnerDisplayName: row.partner_display_name ? String(row.partner_display_name) : null,
  };
}

function isWorkGrant(g: ShareGrant): boolean {
  return !g.userSpaceId && !g.goalPlanId && Boolean(g.workstreamId || g.folderId || g.projectId);
}

function getTargetFilter(target: WorkShareTarget): { column: 'workstream_id' | 'folder_id' | 'project_id'; id: string } {
  if (target.kind === 'workstream') return { column: 'workstream_id', id: target.id };
  if (target.kind === 'folder') return { column: 'folder_id', id: target.id };
  return { column: 'project_id', id: target.id };
}

export function getGrantsForWorkTarget(grants: ShareGrant[], target: WorkShareTarget): ShareGrant[] {
  return grants.filter((g) => {
    if (g.status !== 'pending' && g.status !== 'accepted') return false;
    if (g.userSpaceId || g.goalPlanId) return false;
    if (target.kind === 'workstream') return g.workstreamId === target.id;
    if (target.kind === 'folder') return g.folderId === target.id;
    return g.projectId === target.id;
  });
}

async function fetchParticipantProfiles(): Promise<Record<string, string>> {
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

export async function fetchWorkSharingState(): Promise<WorkSharingState> {
  const empty: WorkSharingState = {
    currentUserId: null,
    outgoingGrants: [],
    incomingPendingGrants: [],
    sharedBundles: [],
    participantNames: {},
  };
  if (!isSupabaseConfigured()) return empty;

  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const currentUserId = session?.user?.id ?? null;
    if (!currentUserId) return empty;

    try {
      await supabase.rpc('claim_pending_share_grants');
    } catch {
      // ignore if offline or migration not applied yet
    }

    const [outgoingRes, incomingRes, participantNames] = await Promise.all([
      supabase
        .from('share_grants')
        .select('*')
        .eq('invited_by_user_id', currentUserId)
        .is('user_space_id', null)
        .is('goal_plan_id', null)
        .order('invited_at', { ascending: false }),
      supabase
        .from('share_grants')
        .select('*')
        .eq('shared_with_user_id', currentUserId)
        .neq('invited_by_user_id', currentUserId)
        .is('user_space_id', null)
        .is('goal_plan_id', null)
        .order('invited_at', { ascending: false }),
      fetchParticipantProfiles(),
    ]);

    const outgoingGrants =
      !outgoingRes.error && Array.isArray(outgoingRes.data)
        ? (outgoingRes.data as Record<string, unknown>[]).map(mapGrantRow).filter(isWorkGrant)
        : [];

    const incomingGrants =
      !incomingRes.error && Array.isArray(incomingRes.data)
        ? (incomingRes.data as Record<string, unknown>[]).map(mapGrantRow).filter(isWorkGrant)
        : [];

    const incomingPendingGrants = incomingGrants.filter((g) => g.status === 'pending');
    const acceptedIncoming = incomingGrants.filter((g) => g.status === 'accepted');

    if (acceptedIncoming.length === 0) {
      return {
        currentUserId,
        outgoingGrants,
        incomingPendingGrants,
        sharedBundles: [],
        participantNames,
      };
    }

    // Fetch partner work rows strictly in memory (NEVER write to local Dexie)
    const [wsRes, fldRes, projRes, taskRes] = await Promise.all([
      supabase.from('workstreams').select('*').neq('user_id', currentUserId),
      supabase.from('work_folders').select('*').neq('user_id', currentUserId),
      supabase
        .from('projects')
        .select('*')
        .eq('space_id', 'work')
        .neq('user_id', currentUserId),
      supabase
        .from('life_tasks')
        .select('*')
        .eq('space_id', 'work')
        .neq('user_id', currentUserId),
    ]);

    const partnerWorkstreams =
      !wsRes.error && Array.isArray(wsRes.data)
        ? (wsRes.data as Array<Record<string, unknown>>)
        : [];
    const partnerFolders =
      !fldRes.error && Array.isArray(fldRes.data)
        ? (fldRes.data as Array<Record<string, unknown>>)
        : [];
    const partnerProjects =
      !projRes.error && Array.isArray(projRes.data)
        ? (projRes.data as Array<Record<string, unknown>>)
        : [];
    const partnerTasks =
      !taskRes.error && Array.isArray(taskRes.data)
        ? (taskRes.data as Array<Record<string, unknown>>)
        : [];

    const sharedBundles: SharedWorkBundle[] = [];

    for (const grant of acceptedIncoming) {
      const ownerId = grant.invitedByUserId;
      const ownerName =
        participantNames[ownerId] || grant.partnerDisplayName || 'Partner';

      if (grant.workstreamId) {
        const wsRows = partnerWorkstreams.filter(
          (r) => String(r.user_id) === ownerId && String(r.id) === grant.workstreamId
        );
        const fldRows = partnerFolders.filter(
          (r) => String(r.user_id) === ownerId && String(r.workstream_id) === grant.workstreamId
        );
        const fldIds = new Set(fldRows.map((r) => String(r.id)));
        const projRows = partnerProjects.filter(
          (r) =>
            String(r.user_id) === ownerId &&
            (String(r.workstream_id ?? '') === grant.workstreamId ||
              (r.folder_id && fldIds.has(String(r.folder_id))))
        );
        const projIds = new Set(projRows.map((r) => String(r.id)));
        const tRows = partnerTasks.filter(
          (r) =>
            String(r.user_id) === ownerId &&
            (String(r.workstream_id ?? '') === grant.workstreamId ||
              (r.project_id && projIds.has(String(r.project_id))))
        );

        const mappedWs = wsRows.map((r) =>
          workstreamFromCloud(r as Parameters<typeof workstreamFromCloud>[0])
        );
        const primaryWs = mappedWs[0];
        sharedBundles.push({
          grant,
          targetKind: 'workstream',
          targetId: grant.workstreamId,
          title: primaryWs?.name || 'Shared Space',
          color: primaryWs?.color || '#7b68ee',
          icon: primaryWs?.icon,
          ownerName,
          workstreams: mappedWs,
          folders: fldRows.map((r) =>
            workFolderFromCloud(r as Parameters<typeof workFolderFromCloud>[0])
          ),
          projects: projRows.map((r) =>
            projectFromCloud(r as Parameters<typeof projectFromCloud>[0])
          ),
          tasks: tRows.map((r) =>
            taskFromCloud(r as Parameters<typeof taskFromCloud>[0])
          ),
        });
      } else if (grant.folderId) {
        const fldRows = partnerFolders.filter(
          (r) => String(r.user_id) === ownerId && String(r.id) === grant.folderId
        );
        const projRows = partnerProjects.filter(
          (r) => String(r.user_id) === ownerId && String(r.folder_id ?? '') === grant.folderId
        );
        const projIds = new Set(projRows.map((r) => String(r.id)));
        const tRows = partnerTasks.filter(
          (r) => String(r.user_id) === ownerId && r.project_id && projIds.has(String(r.project_id))
        );
        const primaryFld = fldRows[0]
          ? workFolderFromCloud(fldRows[0] as Parameters<typeof workFolderFromCloud>[0])
          : undefined;

        sharedBundles.push({
          grant,
          targetKind: 'folder',
          targetId: grant.folderId,
          title: primaryFld?.name || 'Shared Folder',
          color: primaryFld?.color || '#7b68ee',
          icon: primaryFld?.icon,
          ownerName,
          workstreams: [],
          folders: primaryFld ? [primaryFld] : [],
          projects: projRows.map((r) =>
            projectFromCloud(r as Parameters<typeof projectFromCloud>[0])
          ),
          tasks: tRows.map((r) =>
            taskFromCloud(r as Parameters<typeof taskFromCloud>[0])
          ),
        });
      } else if (grant.projectId) {
        const projRows = partnerProjects.filter(
          (r) => String(r.user_id) === ownerId && String(r.id) === grant.projectId
        );
        const tRows = partnerTasks.filter(
          (r) => String(r.user_id) === ownerId && String(r.project_id ?? '') === grant.projectId
        );
        const primaryProj = projRows[0]
          ? projectFromCloud(projRows[0] as Parameters<typeof projectFromCloud>[0])
          : undefined;

        sharedBundles.push({
          grant,
          targetKind: 'project',
          targetId: grant.projectId,
          title: primaryProj?.title || 'Shared List',
          color: primaryProj?.color || '#3b82f6',
          icon: primaryProj?.icon,
          ownerName,
          workstreams: [],
          folders: [],
          projects: primaryProj ? [primaryProj] : [],
          tasks: tRows.map((r) =>
            taskFromCloud(r as Parameters<typeof taskFromCloud>[0])
          ),
        });
      }
    }

    return {
      currentUserId,
      outgoingGrants,
      incomingPendingGrants,
      sharedBundles,
      participantNames,
    };
  } catch {
    return empty;
  }
}

export async function inviteWorkCollaborator(
  target: WorkShareTarget,
  email: string,
  permission: SharePermission
): Promise<{ success: boolean; error?: string; grant?: ShareGrant }> {
  if (!isSupabaseConfigured()) {
    return { success: false, error: 'Supabase is not configured on this device.' };
  }
  const normalized = normalizeShareEmail(email);
  if (!SIMPLE_EMAIL_RE.test(normalized)) {
    return { success: false, error: 'Please enter a valid email address.' };
  }

  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    if (!userId) {
      return { success: false, error: 'Please sign in to share.' };
    }
    if (session.user.email && normalizeShareEmail(session.user.email) === normalized) {
      return { success: false, error: 'You cannot invite yourself.' };
    }

    const filter = getTargetFilter(target);
    const id = `sg_work_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date().toISOString();

    const payload: Record<string, unknown> = {
      id,
      user_id: userId,
      invited_by_user_id: userId,
      shared_with_user_id: null,
      invited_email: normalized,
      user_space_id: null,
      task_id: null,
      project_id: filter.column === 'project_id' ? filter.id : null,
      goal_plan_id: null,
      workstream_id: filter.column === 'workstream_id' ? filter.id : null,
      folder_id: filter.column === 'folder_id' ? filter.id : null,
      section_scope: 'all',
      permission,
      status: 'pending',
      invited_at: now,
      partner_display_name: normalized.split('@')[0],
    };

    const { data, error } = await supabase
      .from('share_grants')
      .insert(payload)
      .select('*')
      .single();

    if (error) {
      return { success: false, error: error.message || 'Could not send invitation.' };
    }

    return {
      success: true,
      grant: mapGrantRow(data as Record<string, unknown>),
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Unexpected error while sharing.',
    };
  }
}

export async function updateWorkGrantPermission(
  grantId: string,
  permission: SharePermission
): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const { error } = await supabase
    .from('share_grants')
    .update({ permission })
    .eq('id', grantId);
  return !error;
}

export async function revokeWorkGrant(grantId: string): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const { error } = await supabase
    .from('share_grants')
    .update({ status: 'revoked', revoked_at: new Date().toISOString() })
    .eq('id', grantId);
  return !error;
}

export async function revokeAllGrantsForWorkTarget(
  grants: ShareGrant[],
  target: WorkShareTarget
): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const targetGrants = getGrantsForWorkTarget(grants, target);
  if (targetGrants.length === 0) return true;
  const ids = targetGrants.map((g) => g.id);
  const { error } = await supabase
    .from('share_grants')
    .update({ status: 'revoked', revoked_at: new Date().toISOString() })
    .in('id', ids);
  return !error;
}

export async function respondToWorkShareGrant(
  grantId: string,
  accept: boolean
): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const { error } = await supabase
    .from('share_grants')
    .update({
      status: accept ? 'accepted' : 'declined',
      responded_at: new Date().toISOString(),
    })
    .eq('id', grantId);
  return !error;
}

/** Direct Supabase write for a shared editable work task (never touches local Dexie) */
export async function saveSharedWorkTask(
  ownerId: string,
  task: LifeTask
): Promise<{ success: boolean; error?: string; task?: LifeTask }> {
  if (!isSupabaseConfigured()) {
    return { success: false, error: 'Offline' };
  }
  const normalized: LifeTask = {
    ...task,
    spaceId: 'work',
    updatedAt: new Date().toISOString(),
  };
  const payload = taskToCloud(ownerId, normalized);
  const { data, error } = await supabase
    .from('life_tasks')
    .upsert(payload)
    .select('*')
    .single();
  if (error) {
    return { success: false, error: error.message };
  }
  return {
    success: true,
    task: taskFromCloud(data as Parameters<typeof taskFromCloud>[0]),
  };
}

/** Direct Supabase delete for a shared editable work task (never touches local Dexie) */
export async function deleteSharedWorkTask(
  ownerId: string,
  taskId: string,
  attachmentPaths?: string[]
): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const { error } = await supabase
    .from('life_tasks')
    .delete()
    .eq('user_id', ownerId)
    .eq('space_id', 'work')
    .eq('id', taskId);
  if (!error && attachmentPaths && attachmentPaths.length > 0) {
    void removeTaskAttachmentFiles(attachmentPaths);
  }
  return !error;
}

export function subscribeWorkSharingRealtime(onChange: () => void): () => void {
  if (!isSupabaseConfigured()) return () => {};
  const channel = supabase
    .channel(`work-sharing-${Date.now()}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'share_grants' },
      () => onChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'workstreams' },
      () => onChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'work_folders' },
      () => onChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'projects', filter: 'space_id=eq.work' },
      () => onChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'life_tasks', filter: 'space_id=eq.work' },
      () => onChange()
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
