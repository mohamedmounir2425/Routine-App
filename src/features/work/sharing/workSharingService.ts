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

export type WorkShareTargetKind = 'workspace' | 'workstream' | 'folder' | 'project';

export interface WorkShareTarget {
  kind: WorkShareTargetKind;
  id: string;
  name: string;
  color?: string;
  icon?: string;
  workstreamId?: string;
  folderId?: string | null;
  isPrivate?: boolean;
  includeChildren?: boolean;
}

export interface SharedWorkBundle {
  grant: ShareGrant;
  targetKind: WorkShareTargetKind;
  targetId: string;
  includeChildren: boolean;
  title: string;
  color: string;
  icon?: string;
  ownerName: string;
  workstreams: Workstream[];
  folders: WorkFolder[];
  projects: LifeProject[];
  tasks: LifeTask[];
  linkedDependencyTaskIds?: string[];
}

export interface WorkSharingState {
  currentUserId: string | null;
  outgoingGrants: ShareGrant[];
  incomingPendingGrants: ShareGrant[];
  sharedBundles: SharedWorkBundle[];
  participantNames: Record<string, string>;
  participantAvatars: Record<string, string>;
}

export const WORK_SHARING_LIMITS = {
  grants: 100,
  workstreams: 50,
  folders: 150,
  projects: 200,
  tasks: 500,
  defaultDebounceMs: 800,
} as const;

export const WORK_SHARING_COLUMNS = {
  share_grants:
    'id,user_id,invited_by_user_id,shared_with_user_id,invited_email,user_space_id,task_id,project_id,goal_plan_id,workstream_id,folder_id,include_children,target_title,section_scope,permission,status,partner_display_name,invited_at,responded_at,revoked_at',
  workstreams:
    'id,user_id,name,description,engagement_type,color,icon,default_permission,is_private,hourly_rate,currency,weekly_target_hours,sort_order,is_favorite,is_archived,created_at,updated_at',
  work_folders:
    'id,user_id,workstream_id,name,description,color,icon,is_favorite,is_private,is_archived,sort_order,created_at,updated_at',
  projects:
    'id,user_id,space_id,title,description,status,steps,next_action_id,next_action_title,target_date,review_date,household_id,visibility,created_at,completed_at,workstream_id,folder_id,start_date,color,icon,hourly_rate,is_favorite,is_archived,repository_url,dev_url,api_url,branch,run_command,requires_vpn,setup_notes,custom_fields',
  life_tasks:
    'id,user_id,space_id,title,description,due_date,scheduled_time,estimated_minutes,priority,status,is_completed,completed_at,is_recurring,recurrence_rule,recurring_completion_dates,source_type,source_id,project_id,plan_id,milestone_id,focus_sessions,actual_minutes,waiting_context,interruption_context,deadline_at,commitment,goal_impact,depends_on_task_ids,available_from,is_someday,review_date,task_category,household_id,visibility,assigned_user_id,completed_by_user_id,workstream_id,start_date,board_order,subtasks,is_all_day,start_at,end_at,calendar_item_type,tags,is_favorite,is_archived,checklists,attachments,assignees,custom_field_values,created_at,updated_at,client_data_version',
} as const;

const SHARE_GRANTS_COLUMNS_LEGACY = WORK_SHARING_COLUMNS.share_grants.replace(
  ',include_children,target_title,',
  ','
);
const PROJECTS_COLUMNS_LEGACY = WORK_SHARING_COLUMNS.projects.replace(',custom_fields', '');
const LIFE_TASKS_COLUMNS_LEGACY = WORK_SHARING_COLUMNS.life_tasks
  .replace(',assignees,', ',')
  .replace(',custom_field_values,', ',');

function isMissingAssigneesColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const msg = error.message?.toLowerCase() ?? '';
  return (
    error.code === '42703' ||
    msg.includes('assignees') ||
    msg.includes('custom_field_values') ||
    msg.includes('custom_fields')
  );
}

function isMissingShareScopeColumnsError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const msg = error.message?.toLowerCase() ?? '';
  return (
    error.code === '42703' ||
    msg.includes('include_children') ||
    msg.includes('target_title')
  );
}

let inFlightSharingFetch: Promise<WorkSharingState> | null = null;
let claimedSharingUserId: string | null = null;

export type WorkRealtimeTable =
  | 'share_grants'
  | 'workstreams'
  | 'work_folders'
  | 'projects'
  | 'life_tasks';

export interface WorkRealtimeEvent {
  table: WorkRealtimeTable;
  eventType: 'INSERT' | 'UPDATE' | 'DELETE';
  newRow: Record<string, unknown> | null;
  oldRow: Record<string, unknown> | null;
}

export interface WorkSharingRealtimeOptions {
  currentUserId: string | null;
  ownerIds: string[];
  hasActiveOutgoingShares?: boolean;
  onChange: () => void;
  onEvent?: (event: WorkRealtimeEvent) => void;
  debounceMs?: number;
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
    includeChildren: row.include_children === false ? false : true,
    targetTitle: row.target_title ? String(row.target_title) : null,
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
  if (g.goalPlanId) return false;
  if (g.userSpaceId === 'work') return true;
  return !g.userSpaceId && Boolean(g.workstreamId || g.folderId || g.projectId);
}

function getTargetFilter(
  target: WorkShareTarget
): { column: 'workspace' | 'workstream_id' | 'folder_id' | 'project_id'; id: string } {
  if (target.kind === 'workspace') return { column: 'workspace', id: 'work' };
  if (target.kind === 'workstream') return { column: 'workstream_id', id: target.id };
  if (target.kind === 'folder') return { column: 'folder_id', id: target.id };
  return { column: 'project_id', id: target.id };
}

export function getGrantsForWorkTarget(grants: ShareGrant[], target: WorkShareTarget): ShareGrant[] {
  return grants.filter((g) => {
    if (g.status !== 'pending' && g.status !== 'accepted') return false;
    if (g.goalPlanId) return false;
    if (target.kind === 'workspace') return g.userSpaceId === 'work';
    if (g.userSpaceId) return false;
    if (target.kind === 'workstream') return g.workstreamId === target.id;
    if (target.kind === 'folder') return g.folderId === target.id;
    return g.projectId === target.id;
  });
}

export interface SpaceTreeResolution {
  targets: WorkShareTarget[];
  mode: 'full_space' | 'direct_only' | 'custom' | 'empty';
}

/**
 * Translates interactive Hierarchy Tree checkboxes into minimal existing `share_grants` targets
 * (zero new DB tables):
 * - All checked -> 1 Space grant (`includeChildren: true`)
 * - Space + direct lists only (no folders/folder-lists) -> 1 Space grant (`includeChildren: false`)
 * - Partial subset -> 1 Folder grant per fully-checked folder + 1 List grant per individual checked list
 */
export function resolveSpaceTreeShareTargets(
  ws: Workstream,
  foldersInSpace: WorkFolder[],
  projectsInSpace: LifeProject[],
  selectedKeys: Set<string>
): SpaceTreeResolution {
  const activeFolders = foldersInSpace.filter((f) => !f.isArchived);
  const activeProjects = projectsInSpace.filter((p) => !p.isArchived);
  const directProjects = activeProjects.filter((p) => !p.folderId);

  const wsKey = `ws:${ws.id}`;
  const allFoldersChecked = activeFolders.every((f) => selectedKeys.has(`fld:${f.id}`));
  const allProjectsChecked = activeProjects.every((p) => selectedKeys.has(`proj:${p.id}`));
  const allDirectChecked = directProjects.every((p) => selectedKeys.has(`proj:${p.id}`));
  const noFoldersChecked = activeFolders.every((f) => !selectedKeys.has(`fld:${f.id}`));
  const noFolderProjectsChecked = activeProjects
    .filter((p) => Boolean(p.folderId))
    .every((p) => !selectedKeys.has(`proj:${p.id}`));

  if (
    selectedKeys.has(wsKey) &&
    allFoldersChecked &&
    allProjectsChecked
  ) {
    return {
      mode: 'full_space',
      targets: [
        {
          kind: 'workstream',
          id: ws.id,
          name: ws.name,
          color: ws.color,
          icon: ws.icon,
          isPrivate: ws.isPrivate,
          includeChildren: true,
        },
      ],
    };
  }

  if (
    selectedKeys.has(wsKey) &&
    allDirectChecked &&
    noFoldersChecked &&
    noFolderProjectsChecked &&
    (activeFolders.length > 0 || directProjects.length > 0)
  ) {
    return {
      mode: 'direct_only',
      targets: [
        {
          kind: 'workstream',
          id: ws.id,
          name: ws.name,
          color: ws.color,
          icon: ws.icon,
          isPrivate: ws.isPrivate,
          includeChildren: false,
        },
      ],
    };
  }

  const targets: WorkShareTarget[] = [];
  for (const fld of activeFolders) {
    const fldLists = activeProjects.filter((p) => p.folderId === fld.id);
    const allFldListsChecked = fldLists.every((p) => selectedKeys.has(`proj:${p.id}`));
    if (selectedKeys.has(`fld:${fld.id}`) && allFldListsChecked) {
      targets.push({
        kind: 'folder',
        id: fld.id,
        name: fld.name,
        color: fld.color,
        icon: fld.icon,
        workstreamId: ws.id,
        isPrivate: fld.isPrivate,
        includeChildren: true,
      });
    } else {
      for (const proj of fldLists) {
        if (selectedKeys.has(`proj:${proj.id}`)) {
          targets.push({
            kind: 'project',
            id: proj.id,
            name: proj.title,
            color: proj.color,
            icon: proj.icon,
            workstreamId: ws.id,
            folderId: fld.id,
            includeChildren: true,
          });
        }
      }
    }
  }

  for (const proj of directProjects) {
    if (selectedKeys.has(`proj:${proj.id}`)) {
      targets.push({
        kind: 'project',
        id: proj.id,
        name: proj.title,
        color: proj.color,
        icon: proj.icon,
        workstreamId: ws.id,
        folderId: null,
        includeChildren: true,
      });
    }
  }

  return {
    mode: targets.length > 0 ? 'custom' : 'empty',
    targets,
  };
}

export function describeWorkShareScope(
  kind: WorkShareTargetKind,
  includeChildren: boolean,
  dir: 'ltr' | 'rtl' = 'ltr'
): { kindLabel: string; modeBadge: string; description: string } {
  const isRtl = dir === 'rtl';
  if (kind === 'workspace') {
    return {
      kindLabel: isRtl ? 'مساحة العمل بالكامل' : 'Whole Workspace',
      modeBadge: isRtl ? 'الكل + التوابع' : 'Everything',
      description: isRtl
        ? 'كل المساحات والمجلدات والقوائم والمهام داخل مساحة العمل'
        : 'All Spaces, Folders, Lists, and Tasks in Work Space',
    };
  }
  if (kind === 'workstream') {
    return includeChildren
      ? {
          kindLabel: isRtl ? 'مساحة' : 'Space',
          modeBadge: isRtl ? 'مع كل التوابع' : 'With contents',
          description: isRtl
            ? 'المساحة + جميع المجلدات والقوائم والمهام بداخلها'
            : 'Space + all nested Folders, Lists, and Tasks',
        }
      : {
          kindLabel: isRtl ? 'مساحة' : 'Space',
          modeBadge: isRtl ? 'مباشرة فقط' : 'Direct only',
          description: isRtl
            ? 'المساحة وقوائمها المباشرة فقط (بدون المجلدات)'
            : 'Space & direct Lists only (excludes Folders)',
        };
  }
  if (kind === 'folder') {
    return includeChildren
      ? {
          kindLabel: isRtl ? 'مجلد' : 'Folder',
          modeBadge: isRtl ? 'مع قوائمه ومهامه' : 'With Lists & Tasks',
          description: isRtl
            ? 'المجلد + جميع قوائمه والمهام بداخلها'
            : 'Folder + all Lists and Tasks inside it',
        }
      : {
          kindLabel: isRtl ? 'مجلد' : 'Folder',
          modeBadge: isRtl ? 'الهيكل فقط' : 'Overview only',
          description: isRtl
            ? 'المجلد وأسماء قوائمه فقط (بدون المهام)'
            : 'Folder & List structure only (no Tasks)',
        };
  }
  return includeChildren
    ? {
        kindLabel: isRtl ? 'قائمة / مشروع' : 'List / Project',
        modeBadge: isRtl ? 'مع الاعتمادات' : 'With dependencies',
        description: isRtl
          ? 'القائمة ومهامها + المهام المرتبطة بها (عرض للقراءة)'
          : 'List & tasks + linked dependency tasks (read-only)',
      }
    : {
        kindLabel: isRtl ? 'قائمة / مشروع' : 'List / Project',
        modeBadge: isRtl ? 'القائمة فقط' : 'List only',
        description: isRtl
          ? 'القائمة ومهامها المباشرة فقط بدون اعتمادات خارجية'
          : 'List & its direct tasks only (no external deps)',
      };
}

export interface WorkShareImpact {
  spaces: number;
  folders: number;
  lists: number;
  tasks: number;
  linkedDeps: number;
}

export function computeWorkShareImpact(
  target: WorkShareTarget,
  includeChildren: boolean,
  data: {
    workstreams: Workstream[];
    folders: WorkFolder[];
    projects: LifeProject[];
    tasks: LifeTask[];
  }
): WorkShareImpact {
  if (target.kind === 'workspace') {
    return {
      spaces: data.workstreams.length,
      folders: data.folders.length,
      lists: data.projects.length,
      tasks: data.tasks.length,
      linkedDeps: 0,
    };
  }
  if (target.kind === 'workstream') {
    const foldersInWs = includeChildren
      ? data.folders.filter((f) => f.workstreamId === target.id)
      : [];
    const folderIds = new Set(foldersInWs.map((f) => f.id));
    const listsInWs = data.projects.filter((p) =>
      includeChildren
        ? p.workstreamId === target.id || Boolean(p.folderId && folderIds.has(p.folderId))
        : p.workstreamId === target.id && !p.folderId
    );
    const listIds = new Set(listsInWs.map((p) => p.id));
    const tasksInWs = data.tasks.filter((t) =>
      includeChildren
        ? t.workstreamId === target.id || Boolean(t.projectId && listIds.has(t.projectId))
        : (t.workstreamId === target.id && !t.projectId) ||
          Boolean(t.projectId && listIds.has(t.projectId))
    );
    return {
      spaces: data.workstreams.some((w) => w.id === target.id) ? 1 : 0,
      folders: foldersInWs.length,
      lists: listsInWs.length,
      tasks: tasksInWs.length,
      linkedDeps: 0,
    };
  }
  if (target.kind === 'folder') {
    const listsInFld = data.projects.filter((p) => p.folderId === target.id);
    const listIds = new Set(listsInFld.map((p) => p.id));
    const tasksInFld = includeChildren
      ? data.tasks.filter((t) => Boolean(t.projectId && listIds.has(t.projectId)))
      : [];
    return {
      spaces: 0,
      folders: data.folders.some((f) => f.id === target.id) ? 1 : 0,
      lists: listsInFld.length,
      tasks: tasksInFld.length,
      linkedDeps: 0,
    };
  }
  // project
  const directTasks = data.tasks.filter((t) => t.projectId === target.id);
  const directIds = new Set(directTasks.map((t) => t.id));
  let linkedDeps = 0;
  if (includeChildren) {
    const depIds = new Set<string>();
    for (const t of directTasks) {
      for (const depId of t.dependsOnTaskIds ?? []) {
        if (depId && !directIds.has(depId)) depIds.add(depId);
      }
    }
    linkedDeps = data.tasks.filter((t) => depIds.has(t.id)).length;
  }
  return {
    spaces: 0,
    folders: 0,
    lists: data.projects.some((p) => p.id === target.id) ? 1 : 0,
    tasks: directTasks.length,
    linkedDeps,
  };
}

async function fetchParticipantProfiles(): Promise<{
  names: Record<string, string>;
  avatars: Record<string, string>;
}> {
  if (!isSupabaseConfigured()) return { names: {}, avatars: {} };
  try {
    const avatarRes = await supabase.rpc('get_share_participant_avatars');
    if (!avatarRes.error && Array.isArray(avatarRes.data)) {
      const names: Record<string, string> = {};
      const avatars: Record<string, string> = {};
      for (const row of avatarRes.data as Array<{
        user_id?: string;
        display_name?: string;
        avatar_url?: string | null;
      }>) {
        if (row.user_id && row.display_name) names[row.user_id] = row.display_name;
        if (row.user_id && row.avatar_url) avatars[row.user_id] = row.avatar_url;
      }
      return { names, avatars };
    }
    const { data, error } = await supabase.rpc('get_share_participant_profiles');
    if (error || !Array.isArray(data)) return { names: {}, avatars: {} };
    const names: Record<string, string> = {};
    for (const row of data as Array<{ user_id?: string; display_name?: string }>) {
      if (row.user_id && row.display_name) {
        names[row.user_id] = row.display_name;
      }
    }
    return { names, avatars: {} };
  } catch {
    return { names: {}, avatars: {} };
  }
}

export function fetchWorkSharingState(options?: {
  force?: boolean;
  claimPending?: boolean;
}): Promise<WorkSharingState> {
  if (!options?.force && inFlightSharingFetch) {
    return inFlightSharingFetch;
  }
  const run = loadWorkSharingStateInternal(Boolean(options?.claimPending)).finally(() => {
    if (inFlightSharingFetch === run) {
      inFlightSharingFetch = null;
    }
  });
  inFlightSharingFetch = run;
  return run;
}

async function loadWorkSharingStateInternal(claimPending = false): Promise<WorkSharingState> {
  const empty: WorkSharingState = {
    currentUserId: null,
    outgoingGrants: [],
    incomingPendingGrants: [],
    sharedBundles: [],
    participantNames: {},
    participantAvatars: {},
  };
  if (!isSupabaseConfigured()) return empty;

  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const currentUserId = session?.user?.id ?? null;
    if (!currentUserId) {
      claimedSharingUserId = null;
      return empty;
    }

    if (claimPending || claimedSharingUserId !== currentUserId) {
      try {
        await supabase.rpc('claim_pending_share_grants');
        claimedSharingUserId = currentUserId;
      } catch {
        // ignore if offline or migration not applied yet
      }
    }

    const fetchGrantsWithFallback = async (direction: 'outgoing' | 'incoming') => {
      const run = (cols: string) => {
        const base = supabase.from('share_grants').select(cols);
        const scoped =
          direction === 'outgoing'
            ? base.eq('invited_by_user_id', currentUserId)
            : base
                .eq('shared_with_user_id', currentUserId)
                .neq('invited_by_user_id', currentUserId);
        return scoped
          .or('user_space_id.is.null,user_space_id.eq.work')
          .is('goal_plan_id', null)
          .order('invited_at', { ascending: false })
          .limit(WORK_SHARING_LIMITS.grants);
      };
      const primary = await run(WORK_SHARING_COLUMNS.share_grants);
      if (isMissingShareScopeColumnsError(primary.error)) {
        return run(SHARE_GRANTS_COLUMNS_LEGACY);
      }
      return primary;
    };

    const [outgoingRes, incomingRes, participantMeta] = await Promise.all([
      fetchGrantsWithFallback('outgoing'),
      fetchGrantsWithFallback('incoming'),
      fetchParticipantProfiles(),
    ]);
    const participantNames = { ...participantMeta.names };
    const participantAvatars = { ...participantMeta.avatars };

    const meta = session?.user?.user_metadata as
      | { full_name?: string; name?: string; avatar_url?: string; picture?: string }
      | undefined;
    const selfName =
      meta?.full_name?.trim() ||
      meta?.name?.trim() ||
      session?.user?.email?.split('@')[0]?.trim();
    const selfAvatar = meta?.avatar_url?.trim() || meta?.picture?.trim();
    if (selfName && (!participantNames[currentUserId] || participantNames[currentUserId] === 'عضو مشارك')) {
      participantNames[currentUserId] = selfName;
    }
    if (selfAvatar && !participantAvatars[currentUserId]) {
      participantAvatars[currentUserId] = selfAvatar;
    }

    const outgoingGrants =
      !outgoingRes.error && Array.isArray(outgoingRes.data)
        ? (outgoingRes.data as unknown as Record<string, unknown>[]).map(mapGrantRow).filter(isWorkGrant)
        : [];

    const incomingGrants =
      !incomingRes.error && Array.isArray(incomingRes.data)
        ? (incomingRes.data as unknown as Record<string, unknown>[]).map(mapGrantRow).filter(isWorkGrant)
        : [];

    for (const g of outgoingGrants) {
      if (!g.sharedWithUserId) continue;
      if (!participantNames[g.sharedWithUserId] || participantNames[g.sharedWithUserId] === 'عضو مشارك') {
        const fallback = g.partnerDisplayName?.trim() || g.invitedEmail?.split('@')[0]?.trim();
        if (fallback) participantNames[g.sharedWithUserId] = fallback;
      }
    }
    for (const g of incomingGrants) {
      if (!g.invitedByUserId) continue;
      if (!participantNames[g.invitedByUserId] || participantNames[g.invitedByUserId] === 'عضو مشارك') {
        const fallback = g.partnerDisplayName?.trim();
        if (fallback) participantNames[g.invitedByUserId] = fallback;
      }
    }

    const incomingPendingGrants = incomingGrants.filter((g) => g.status === 'pending');
    const acceptedIncoming = incomingGrants.filter((g) => g.status === 'accepted');

    if (acceptedIncoming.length === 0) {
      return {
        currentUserId,
        outgoingGrants,
        incomingPendingGrants,
        sharedBundles: [],
        participantNames,
        participantAvatars,
      };
    }

    const ownerIds = [...new Set(acceptedIncoming.map((g) => g.invitedByUserId).filter(Boolean))];

    // Fetch partner work rows strictly in memory (NEVER write to local Dexie)
    const fetchTasksWithFallback = async () => {
      const primary = await supabase
        .from('life_tasks')
        .select(WORK_SHARING_COLUMNS.life_tasks)
        .eq('space_id', 'work')
        .in('user_id', ownerIds)
        .order('id', { ascending: true })
        .limit(WORK_SHARING_LIMITS.tasks);
      if (isMissingAssigneesColumnError(primary.error)) {
        return supabase
          .from('life_tasks')
          .select(LIFE_TASKS_COLUMNS_LEGACY)
          .eq('space_id', 'work')
          .in('user_id', ownerIds)
          .order('id', { ascending: true })
          .limit(WORK_SHARING_LIMITS.tasks);
      }
      return primary;
    };

    const fetchProjectsWithFallback = async () => {
      const primary = await supabase
        .from('projects')
        .select(WORK_SHARING_COLUMNS.projects)
        .eq('space_id', 'work')
        .in('user_id', ownerIds)
        .order('id', { ascending: true })
        .limit(WORK_SHARING_LIMITS.projects);
      if (isMissingAssigneesColumnError(primary.error)) {
        return supabase
          .from('projects')
          .select(PROJECTS_COLUMNS_LEGACY)
          .eq('space_id', 'work')
          .in('user_id', ownerIds)
          .order('id', { ascending: true })
          .limit(WORK_SHARING_LIMITS.projects);
      }
      return primary;
    };

    const [wsRes, fldRes, projRes, taskRes] = await Promise.all([
      supabase
        .from('workstreams')
        .select(WORK_SHARING_COLUMNS.workstreams)
        .in('user_id', ownerIds)
        .order('id', { ascending: true })
        .limit(WORK_SHARING_LIMITS.workstreams),
      supabase
        .from('work_folders')
        .select(WORK_SHARING_COLUMNS.work_folders)
        .in('user_id', ownerIds)
        .order('id', { ascending: true })
        .limit(WORK_SHARING_LIMITS.folders),
      fetchProjectsWithFallback(),
      fetchTasksWithFallback(),
    ]);

    if (wsRes.error) console.warn('Shared workstreams fetch failed:', wsRes.error.message);
    if (fldRes.error) console.warn('Shared folders fetch failed:', fldRes.error.message);
    if (projRes.error) console.warn('Shared projects fetch failed:', projRes.error.message);
    if (taskRes.error) console.warn('Shared tasks fetch failed:', taskRes.error.message);

    const partnerWorkstreams =
      !wsRes.error && Array.isArray(wsRes.data)
        ? (wsRes.data as unknown as Array<Record<string, unknown>>)
        : [];
    const partnerFolders =
      !fldRes.error && Array.isArray(fldRes.data)
        ? (fldRes.data as unknown as Array<Record<string, unknown>>)
        : [];
    const partnerProjects =
      !projRes.error && Array.isArray(projRes.data)
        ? (projRes.data as unknown as Array<Record<string, unknown>>)
        : [];
    const partnerTasks =
      !taskRes.error && Array.isArray(taskRes.data)
        ? (taskRes.data as unknown as Array<Record<string, unknown>>)
        : [];

    const sharedBundles: SharedWorkBundle[] = [];

    for (const grant of acceptedIncoming) {
      const ownerId = grant.invitedByUserId;
      const ownerName =
        participantNames[ownerId] || grant.partnerDisplayName || 'Partner';
      const includeChildren = grant.includeChildren !== false;

      if (grant.userSpaceId === 'work') {
        const wsRows = partnerWorkstreams.filter((r) => String(r.user_id) === ownerId);
        const fldRows = partnerFolders.filter((r) => String(r.user_id) === ownerId);
        const projRows = partnerProjects.filter((r) => String(r.user_id) === ownerId);
        const tRows = partnerTasks.filter((r) => String(r.user_id) === ownerId);

        sharedBundles.push({
          grant,
          targetKind: 'workspace',
          targetId: 'work',
          includeChildren: true,
          title: grant.targetTitle || `${ownerName}'s Work Space`,
          color: '#5e6ad2',
          ownerName,
          workstreams: wsRows.map((r) =>
            workstreamFromCloud(r as Parameters<typeof workstreamFromCloud>[0])
          ),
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
      } else if (grant.workstreamId) {
        const wsRows = partnerWorkstreams.filter(
          (r) => String(r.user_id) === ownerId && String(r.id) === grant.workstreamId
        );
        const fldRows = includeChildren
          ? partnerFolders.filter(
              (r) => String(r.user_id) === ownerId && String(r.workstream_id) === grant.workstreamId
            )
          : [];
        const fldIds = new Set(fldRows.map((r) => String(r.id)));
        const projRows = partnerProjects.filter((r) => {
          if (String(r.user_id) !== ownerId) return false;
          if (includeChildren) {
            return (
              String(r.workstream_id ?? '') === grant.workstreamId ||
              Boolean(r.folder_id && fldIds.has(String(r.folder_id)))
            );
          }
          return String(r.workstream_id ?? '') === grant.workstreamId && !r.folder_id;
        });
        const projIds = new Set(projRows.map((r) => String(r.id)));
        const tRows = partnerTasks.filter((r) => {
          if (String(r.user_id) !== ownerId) return false;
          if (includeChildren) {
            return (
              String(r.workstream_id ?? '') === grant.workstreamId ||
              Boolean(r.project_id && projIds.has(String(r.project_id)))
            );
          }
          return (
            (String(r.workstream_id ?? '') === grant.workstreamId && !r.project_id) ||
            Boolean(r.project_id && projIds.has(String(r.project_id)))
          );
        });

        const mappedWs = wsRows.map((r) =>
          workstreamFromCloud(r as Parameters<typeof workstreamFromCloud>[0])
        );
        const primaryWs = mappedWs[0];
        sharedBundles.push({
          grant,
          targetKind: 'workstream',
          targetId: grant.workstreamId,
          includeChildren,
          title: primaryWs?.name || grant.targetTitle || 'Shared Space',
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
        const tRows = includeChildren
          ? partnerTasks.filter(
              (r) => String(r.user_id) === ownerId && r.project_id && projIds.has(String(r.project_id))
            )
          : [];
        const primaryFld = fldRows[0]
          ? workFolderFromCloud(fldRows[0] as Parameters<typeof workFolderFromCloud>[0])
          : undefined;

        sharedBundles.push({
          grant,
          targetKind: 'folder',
          targetId: grant.folderId,
          includeChildren,
          title: primaryFld?.name || grant.targetTitle || 'Shared Folder',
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
        const directTaskRows = partnerTasks.filter(
          (r) => String(r.user_id) === ownerId && String(r.project_id ?? '') === grant.projectId
        );
        const directIds = new Set(directTaskRows.map((r) => String(r.id)));
        const linkedDepIds = new Set<string>();
        if (includeChildren) {
          for (const row of directTaskRows) {
            const deps = Array.isArray(row.depends_on_task_ids)
              ? (row.depends_on_task_ids as unknown[])
              : [];
            for (const depId of deps) {
              const s = String(depId ?? '');
              if (s && !directIds.has(s)) linkedDepIds.add(s);
            }
          }
        }
        const linkedDepRows = includeChildren
          ? partnerTasks.filter(
              (r) => String(r.user_id) === ownerId && linkedDepIds.has(String(r.id))
            )
          : [];
        const primaryProj = projRows[0]
          ? projectFromCloud(projRows[0] as Parameters<typeof projectFromCloud>[0])
          : undefined;

        sharedBundles.push({
          grant,
          targetKind: 'project',
          targetId: grant.projectId,
          includeChildren,
          title: primaryProj?.title || grant.targetTitle || 'Shared List',
          color: primaryProj?.color || '#3b82f6',
          icon: primaryProj?.icon,
          ownerName,
          workstreams: [],
          folders: [],
          projects: primaryProj ? [primaryProj] : [],
          tasks: [...directTaskRows, ...linkedDepRows].map((r) =>
            taskFromCloud(r as Parameters<typeof taskFromCloud>[0])
          ),
          linkedDependencyTaskIds: linkedDepRows.map((r) => String(r.id)),
        });
      }
    }

    return {
      currentUserId,
      outgoingGrants,
      incomingPendingGrants,
      sharedBundles,
      participantNames,
      participantAvatars,
    };
  } catch {
    return empty;
  }
}

function formatShareGrantError(
  err: { code?: string; message?: string } | null,
  fallback: string
): string {
  const msg = err?.message ?? '';
  if (err?.code === '23505' || /duplicate key value violates unique constraint/i.test(msg)) {
    return 'هذا البريد الإلكتروني مشارك بالفعل على هذا العنصر — يمكنك تعديل صلاحيته أو نطاقه من القائمة بالأسفل.';
  }
  if (err?.code === '42501' || /permission denied for table share_grants/i.test(msg)) {
    return 'صلاحية الكتابة على جدول share_grants غير مفعّلة بعد — طبّق ملف الترحيل 20261230010000_work_share_grants_write_rls.sql في Supabase SQL Editor.';
  }
  return msg || fallback;
}

export async function inviteWorkCollaborator(
  target: WorkShareTarget,
  email: string,
  permission: SharePermission,
  options?: { includeChildren?: boolean }
): Promise<{ success: boolean; error?: string; grant?: ShareGrant; warning?: string }> {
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
    const includeChildren =
      target.kind === 'workspace' ? true : (options?.includeChildren ?? target.includeChildren ?? true);
    const id = `sg_work_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date().toISOString();

    const payload: Record<string, unknown> = {
      id,
      user_id: userId,
      invited_by_user_id: userId,
      shared_with_user_id: null,
      invited_email: normalized,
      user_space_id: filter.column === 'workspace' ? 'work' : null,
      task_id: null,
      project_id: filter.column === 'project_id' ? filter.id : null,
      goal_plan_id: null,
      workstream_id: filter.column === 'workstream_id' ? filter.id : null,
      folder_id: filter.column === 'folder_id' ? filter.id : null,
      include_children: includeChildren,
      target_title: target.name.slice(0, 200),
      section_scope: 'all',
      permission,
      status: 'pending',
      invited_at: now,
      partner_display_name: normalized.split('@')[0],
    };

    let insertRes = await supabase
      .from('share_grants')
      .insert(payload)
      .select(WORK_SHARING_COLUMNS.share_grants)
      .single();

    let warning: string | undefined;
    if (isMissingShareScopeColumnsError(insertRes.error)) {
      const legacyPayload = { ...payload };
      delete legacyPayload.include_children;
      delete legacyPayload.target_title;
      insertRes = await supabase
        .from('share_grants')
        .insert(legacyPayload)
        .select(SHARE_GRANTS_COLUMNS_LEGACY)
        .single();
      if (!insertRes.error && (!includeChildren || target.kind === 'workspace')) {
        warning = 'لتفعيل التمييز الكامل بين مشاركة العنصر فقط أو مع توابعه، طبّق ملف الترحيل 20261230040000_work_full_space_and_selective_sharing_rls.sql في Supabase SQL Editor.';
      }
    }

    if (insertRes.error) {
      return {
        success: false,
        error: formatShareGrantError(insertRes.error, 'Could not send invitation.'),
      };
    }

    return {
      success: true,
      grant: mapGrantRow(insertRes.data as unknown as Record<string, unknown>),
      warning,
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Unexpected error while sharing.',
    };
  }
}

export async function updateWorkGrantIncludeChildren(
  grantId: string,
  includeChildren: boolean
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: false, error: 'Offline' };
  const { error } = await supabase
    .from('share_grants')
    .update({ include_children: includeChildren })
    .eq('id', grantId);
  if (error) {
    if (isMissingShareScopeColumnsError(error)) {
      return {
        ok: false,
        error: 'طبّق ملف الترحيل 20261230040000_work_full_space_and_selective_sharing_rls.sql لتفعيل خيار التوابع.',
      };
    }
    return { ok: false, error: formatShareGrantError(error, error.message) };
  }
  return { ok: true };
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
  if (error) console.warn('updateWorkGrantPermission failed:', formatShareGrantError(error, error.message));
  return !error;
}

export async function revokeWorkGrant(grantId: string): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const { error } = await supabase
    .from('share_grants')
    .update({ status: 'revoked', revoked_at: new Date().toISOString() })
    .eq('id', grantId);
  if (error) console.warn('revokeWorkGrant failed:', formatShareGrantError(error, error.message));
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
  if (error) console.warn('revokeAllGrantsForWorkTarget failed:', formatShareGrantError(error, error.message));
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
  if (error) console.warn('respondToWorkShareGrant failed:', formatShareGrantError(error, error.message));
  return !error;
}

export interface SaveSharedWorkTaskOptions {
  patch?: Partial<LifeTask>;
  expectedUpdatedAt?: string;
  isCreate?: boolean;
}

const TASK_FIELD_TO_CLOUD_COLUMNS: Record<string, string[]> = {
  title: ['title'],
  description: ['description'],
  dueDate: ['due_date'],
  scheduledTime: ['scheduled_time'],
  estimatedMinutes: ['estimated_minutes'],
  priority: ['priority'],
  status: ['status', 'is_completed', 'completed_at'],
  isCompleted: ['status', 'is_completed', 'completed_at'],
  completedAt: ['completed_at'],
  isRecurring: ['is_recurring'],
  recurrenceRule: ['recurrence_rule'],
  recurringCompletionDates: ['recurring_completion_dates'],
  sourceType: ['source_type'],
  sourceId: ['source_id'],
  projectId: ['project_id'],
  planId: ['plan_id'],
  milestoneId: ['milestone_id'],
  focusSessions: ['focus_sessions', 'actual_minutes'],
  actualMinutes: ['actual_minutes'],
  waitingContext: ['waiting_context'],
  interruptionContext: ['interruption_context'],
  deadlineAt: ['deadline_at'],
  commitment: ['commitment'],
  goalImpact: ['goal_impact'],
  dependsOnTaskIds: ['depends_on_task_ids'],
  availableFrom: ['available_from'],
  isSomeday: ['is_someday'],
  reviewDate: ['review_date'],
  taskCategory: ['task_category'],
  householdId: ['household_id'],
  visibility: ['visibility'],
  assignedUserId: ['assigned_user_id'],
  completedByUserId: ['completed_by_user_id'],
  workstreamId: ['workstream_id'],
  startDate: ['start_date'],
  boardOrder: ['board_order'],
  subtasks: ['subtasks'],
  isAllDay: ['is_all_day'],
  startAt: ['start_at'],
  endAt: ['end_at'],
  calendarItemType: ['calendar_item_type'],
  tags: ['tags'],
  isFavorite: ['is_favorite'],
  isArchived: ['is_archived'],
  checklists: ['checklists'],
  attachments: ['attachments'],
  assignees: ['assignees'],
  customFieldValues: ['custom_field_values'],
};

/**
 * Builds a minimal snake_case column patch from changed LifeTask keys so concurrent
 * teammate edits (e.g., subtasks/checklists vs status/priority) do not overwrite each other.
 */
export function buildCloudTaskPatch(
  ownerId: string,
  fullTask: LifeTask,
  patch: Partial<LifeTask>
): Record<string, unknown> {
  const full = taskToCloud(ownerId, fullTask) as Record<string, unknown>;
  const out: Record<string, unknown> = {
    updated_at: full.updated_at,
    client_data_version: full.client_data_version,
  };
  for (const key of Object.keys(patch)) {
    const cols = TASK_FIELD_TO_CLOUD_COLUMNS[key];
    if (!cols) continue;
    for (const col of cols) {
      if (col in full) {
        out[col] = full[col];
      }
    }
  }
  return out;
}

export type MatchedSharedScope =
  | { type: 'shared_workspace'; grantId: string; ownerId: string }
  | { type: 'shared_workstream'; grantId: string; ownerId: string; workstreamId: string }
  | { type: 'shared_folder'; grantId: string; ownerId: string; folderId: string }
  | { type: 'shared_project'; grantId: string; ownerId: string; projectId: string };

/**
 * Matches a deep-link target (?workspace=work, ?workstream=, ?folder=, ?project=) against loaded sharedBundles.
 */
export function findMatchingSharedScope(
  bundles: SharedWorkBundle[],
  target: { kind: WorkShareTargetKind; id: string }
): MatchedSharedScope | null {
  for (const bundle of bundles) {
    const ownerId = bundle.grant.invitedByUserId;
    const grantId = bundle.grant.id;
    if (target.kind === 'workspace') {
      if (bundle.targetKind === 'workspace') {
        return { type: 'shared_workspace', grantId, ownerId };
      }
    } else if (target.kind === 'workstream') {
      if (
        (bundle.targetKind === 'workstream' && bundle.targetId === target.id) ||
        bundle.workstreams.some((w) => w.id === target.id)
      ) {
        return { type: 'shared_workstream', grantId, ownerId, workstreamId: target.id };
      }
    } else if (target.kind === 'folder') {
      if (
        (bundle.targetKind === 'folder' && bundle.targetId === target.id) ||
        bundle.folders.some((f) => f.id === target.id)
      ) {
        return { type: 'shared_folder', grantId, ownerId, folderId: target.id };
      }
    } else if (
      (bundle.targetKind === 'project' && bundle.targetId === target.id) ||
      bundle.projects.some((p) => p.id === target.id)
    ) {
      return { type: 'shared_project', grantId, ownerId, projectId: target.id };
    }
  }
  return null;
}

function formatSharedWorkWriteError(
  err: { code?: string; message?: string } | null,
  fallback: string
): string {
  const msg = err?.message ?? '';
  if (
    err?.code === '42501' ||
    /permission denied for table (life_tasks|projects|workstreams|work_folders)/i.test(msg)
  ) {
    return 'لا توجد صلاحية لتعديل هذه المساحة المشتركة بعد — تأكد من تطبيق تحديث صلاحيات الكتابة على قاعدة البيانات أو أن صلاحيتك Edit.';
  }
  return msg || fallback;
}

/** Direct Supabase write for a shared editable work task (never touches local Dexie) */
export async function saveSharedWorkTask(
  ownerId: string,
  task: LifeTask,
  options?: SaveSharedWorkTaskOptions
): Promise<{ success: boolean; conflict?: boolean; error?: string; task?: LifeTask }> {
  if (!isSupabaseConfigured()) {
    return { success: false, error: 'Offline' };
  }
  const normalized: LifeTask = {
    ...task,
    spaceId: 'work',
    updatedAt: new Date().toISOString(),
  };

    if (options?.isCreate) {
    const payload = taskToCloud(ownerId, normalized) as Record<string, unknown>;
    let insertRes = await supabase
      .from('life_tasks')
      .insert(payload)
      .select(WORK_SHARING_COLUMNS.life_tasks)
      .single();
    if (isMissingAssigneesColumnError(insertRes.error)) {
      const legacyPayload = { ...payload };
      delete legacyPayload.assignees;
      delete legacyPayload.custom_field_values;
      legacyPayload.client_data_version = 5;
      insertRes = await supabase
        .from('life_tasks')
        .insert(legacyPayload)
        .select(LIFE_TASKS_COLUMNS_LEGACY)
        .single();
    }
    if (insertRes.error) {
      return { success: false, error: formatSharedWorkWriteError(insertRes.error, 'تعذر إضافة المهمة المشتركة.') };
    }
    return {
      success: true,
      task: taskFromCloud(insertRes.data as unknown as Parameters<typeof taskFromCloud>[0]),
    };
  }

  let updatePayload: Record<string, unknown>;
  if (options?.patch && Object.keys(options.patch).length > 0) {
    updatePayload = buildCloudTaskPatch(ownerId, normalized, options.patch);
  } else {
    const full = taskToCloud(ownerId, normalized) as Record<string, unknown>;
    delete full.id;
    delete full.user_id;
    updatePayload = full;
  }

  const runUpdate = async (body: Record<string, unknown>, cols: string) => {
    let query = supabase
      .from('life_tasks')
      .update(body)
      .eq('user_id', ownerId)
      .eq('space_id', 'work')
      .eq('id', task.id);
    if (options?.expectedUpdatedAt) {
      query = query.eq('updated_at', options.expectedUpdatedAt);
    }
    return query.select(cols).maybeSingle();
  };

  let updateRes = await runUpdate(updatePayload, WORK_SHARING_COLUMNS.life_tasks);
  if (isMissingAssigneesColumnError(updateRes.error)) {
    const legacyBody = { ...updatePayload };
    delete legacyBody.assignees;
    delete legacyBody.custom_field_values;
    if (typeof legacyBody.client_data_version === 'number') legacyBody.client_data_version = 5;
    updateRes = await runUpdate(legacyBody, LIFE_TASKS_COLUMNS_LEGACY);
  }

  // Handle timestamp serialization mismatch (e.g. ".000Z" vs "+00:00") safely:
  // re-check the server's actual epoch ms before declaring a real conflict.
  if (!updateRes.error && !updateRes.data && options?.expectedUpdatedAt) {
    const expectedMs = Date.parse(options.expectedUpdatedAt);
    const { data: currentRow, error: checkErr } = await supabase
      .from('life_tasks')
      .select('updated_at')
      .eq('user_id', ownerId)
      .eq('space_id', 'work')
      .eq('id', task.id)
      .maybeSingle();
    if (!checkErr && currentRow) {
      const serverUpdatedAt =
        typeof (currentRow as { updated_at?: unknown }).updated_at === 'string'
          ? ((currentRow as { updated_at: string }).updated_at)
          : null;
      const serverMs = serverUpdatedAt ? Date.parse(serverUpdatedAt) : NaN;
      const isSameVersion =
        !serverUpdatedAt ||
        (!Number.isNaN(expectedMs) && !Number.isNaN(serverMs) && Math.abs(serverMs - expectedMs) < 1000);
      if (isSameVersion) {
        const retryUpdate = async (body: Record<string, unknown>, cols: string) =>
          supabase
            .from('life_tasks')
            .update(body)
            .eq('user_id', ownerId)
            .eq('space_id', 'work')
            .eq('id', task.id)
            .select(cols)
            .maybeSingle();
        updateRes = await retryUpdate(updatePayload, WORK_SHARING_COLUMNS.life_tasks);
        if (isMissingAssigneesColumnError(updateRes.error)) {
          const legacyBody = { ...updatePayload };
          delete legacyBody.assignees;
          delete legacyBody.custom_field_values;
          if (typeof legacyBody.client_data_version === 'number') legacyBody.client_data_version = 5;
          updateRes = await retryUpdate(legacyBody, LIFE_TASKS_COLUMNS_LEGACY);
        }
      }
    }
  }

  if (updateRes.error) {
    return { success: false, error: formatSharedWorkWriteError(updateRes.error, 'تعذر حفظ تعديل المهمة المشتركة.') };
  }
  if (!updateRes.data) {
    return {
      success: false,
      conflict: true,
      error: 'تم تعديل المهمة من عضو آخر للتو؛ جارٍ تحديث أحدث نسخة.',
    };
  }
  return {
    success: true,
    task: taskFromCloud(updateRes.data as unknown as Parameters<typeof taskFromCloud>[0]),
  };
}

/** Chunked bulk delete for shared editable work tasks */
export async function batchDeleteSharedWorkTasks(
  ownerId: string,
  taskIds: string[],
  attachmentPaths?: string[]
): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured() || taskIds.length === 0) return { success: false, error: 'Offline' };
  const chunkSize = 50;
  for (let i = 0; i < taskIds.length; i += chunkSize) {
    const chunk = taskIds.slice(i, i + chunkSize);
    const { error } = await supabase
      .from('life_tasks')
      .delete()
      .eq('user_id', ownerId)
      .eq('space_id', 'work')
      .in('id', chunk);
    if (error) {
      return { success: false, error: formatSharedWorkWriteError(error, 'تعذر حذف المهام المشتركة.') };
    }
  }
  if (attachmentPaths && attachmentPaths.length > 0) {
    void removeTaskAttachmentFiles(attachmentPaths);
  }
  return { success: true };
}

/** Chunked bulk patch for shared editable work tasks */
export async function batchUpdateSharedWorkTasks(
  ownerId: string,
  tasks: LifeTask[],
  patch: Partial<LifeTask>
): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured() || tasks.length === 0) return { success: false, error: 'Offline' };
  const sample = { ...tasks[0], ...patch, updatedAt: new Date().toISOString() };
  const body = buildCloudTaskPatch(ownerId, sample, patch);
  delete body.id;
  delete body.user_id;

  const chunkSize = 50;
  for (let i = 0; i < tasks.length; i += chunkSize) {
    const ids = tasks.slice(i, i + chunkSize).map((t) => t.id);
    const runBatch = async (payload: Record<string, unknown>) =>
      supabase
        .from('life_tasks')
        .update(payload)
        .eq('user_id', ownerId)
        .eq('space_id', 'work')
        .in('id', ids);

    let res = await runBatch(body);
    if (isMissingAssigneesColumnError(res.error)) {
      const legacy = { ...body };
      delete legacy.assignees;
      delete legacy.custom_field_values;
      if (typeof legacy.client_data_version === 'number') legacy.client_data_version = 5;
      res = await runBatch(legacy);
    }
    if (res.error) {
      return { success: false, error: formatSharedWorkWriteError(res.error, 'تعذر تحديث المهام المشتركة.') };
    }
  }
  return { success: true };
}

/** Direct Supabase chunked upsert for shared tasks (used by bulk duplicate / undo restore) */
export async function batchUpsertSharedWorkTasks(
  ownerId: string,
  tasks: LifeTask[]
): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured() || tasks.length === 0) return { success: false, error: 'Offline' };
  const chunkSize = 50;
  for (let i = 0; i < tasks.length; i += chunkSize) {
    const payloads = tasks.slice(i, i + chunkSize).map((t) =>
      taskToCloud(ownerId, { ...t, spaceId: 'work', updatedAt: new Date().toISOString() }) as Record<string, unknown>
    );
    let res = await supabase.from('life_tasks').upsert(payloads);
    if (isMissingAssigneesColumnError(res.error)) {
      const legacy = payloads.map((p) => {
        const copy = { ...p };
        delete copy.assignees;
        copy.client_data_version = 5;
        return copy;
      });
      res = await supabase.from('life_tasks').upsert(legacy);
    }
    if (res.error) {
      return { success: false, error: formatSharedWorkWriteError(res.error, 'تعذر حفظ المهام المشتركة.') };
    }
  }
  return { success: true };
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
  if (error) {
    console.warn('deleteSharedWorkTask failed:', formatSharedWorkWriteError(error, error.message));
  }
  if (!error && attachmentPaths && attachmentPaths.length > 0) {
    void removeTaskAttachmentFiles(attachmentPaths);
  }
  return !error;
}

function upsertById<T extends { id: string }>(items: T[], next: T): T[] {
  const idx = items.findIndex((item) => item.id === next.id);
  if (idx === -1) return [...items, next];
  const copy = items.slice();
  copy[idx] = next;
  return copy;
}

function removeById<T extends { id: string }>(items: T[], id: string): { items: T[]; removed: boolean } {
  const idx = items.findIndex((item) => item.id === id);
  if (idx === -1) return { items, removed: false };
  return { items: [...items.slice(0, idx), ...items.slice(idx + 1)], removed: true };
}

/**
 * Pure incremental patcher for sharedBundles when Realtime delivers a single row event.
 * Avoids firing 8+ full Supabase queries for every teammate task/folder/list update.
 */
export function applyRealtimeEventToSharedBundles(
  bundles: SharedWorkBundle[],
  event: WorkRealtimeEvent
): { bundles: SharedWorkBundle[]; changed: boolean; needsRefetch: boolean } {
  if (event.table === 'share_grants') {
    return { bundles, changed: false, needsRefetch: true };
  }

  if (
    event.eventType !== 'DELETE' &&
    (event.table === 'projects' || event.table === 'life_tasks') &&
    event.newRow &&
    typeof event.newRow.space_id === 'string' &&
    event.newRow.space_id !== 'work'
  ) {
    return { bundles, changed: false, needsRefetch: false };
  }

  const row = event.eventType === 'DELETE' ? event.oldRow : event.newRow;
  const rowId = row?.id ? String(row.id) : '';
  const rowOwnerId = row?.user_id ? String(row.user_id) : '';
  if (!rowId) return { bundles, changed: false, needsRefetch: false };

  let changed = false;
  let needsRefetch = false;

  const nextBundles = bundles.map((bundle) => {
    if (rowOwnerId && bundle.grant.invitedByUserId !== rowOwnerId) return bundle;

    if (event.eventType === 'DELETE') {
      if (event.table === 'workstreams') {
        if (bundle.targetKind === 'workstream' && bundle.targetId === rowId) {
          needsRefetch = true;
          return bundle;
        }
        const res = removeById(bundle.workstreams, rowId);
        if (!res.removed) return bundle;
        changed = true;
        return { ...bundle, workstreams: res.items };
      }
      if (event.table === 'work_folders') {
        if (bundle.targetKind === 'folder' && bundle.targetId === rowId) {
          needsRefetch = true;
          return bundle;
        }
        const res = removeById(bundle.folders, rowId);
        if (!res.removed) return bundle;
        changed = true;
        return { ...bundle, folders: res.items };
      }
      if (event.table === 'projects') {
        if (bundle.targetKind === 'project' && bundle.targetId === rowId) {
          needsRefetch = true;
          return bundle;
        }
        const res = removeById(bundle.projects, rowId);
        if (!res.removed) return bundle;
        changed = true;
        return { ...bundle, projects: res.items };
      }
      if (event.table === 'life_tasks') {
        const res = removeById(bundle.tasks, rowId);
        if (!res.removed) return bundle;
        changed = true;
        return { ...bundle, tasks: res.items };
      }
      return bundle;
    }

    if (!event.newRow) return bundle;

    if (event.table === 'workstreams') {
      const ws = workstreamFromCloud(event.newRow as Parameters<typeof workstreamFromCloud>[0]);
      if (bundle.targetKind === 'workspace') {
        changed = true;
        return { ...bundle, workstreams: upsertById(bundle.workstreams, ws) };
      }
      if (bundle.targetKind !== 'workstream' || bundle.targetId !== ws.id) return bundle;
      changed = true;
      return {
        ...bundle,
        title: ws.name || bundle.title,
        color: ws.color || bundle.color,
        icon: ws.icon,
        workstreams: upsertById(bundle.workstreams, ws),
      };
    }

    if (event.table === 'work_folders') {
      const folder = workFolderFromCloud(event.newRow as Parameters<typeof workFolderFromCloud>[0]);
      const belongs =
        bundle.targetKind === 'workspace' ||
        (bundle.targetKind === 'workstream' &&
          bundle.includeChildren !== false &&
          folder.workstreamId === bundle.targetId) ||
        (bundle.targetKind === 'folder' && folder.id === bundle.targetId);
      if (belongs) {
        changed = true;
        const isRoot = bundle.targetKind === 'folder' && folder.id === bundle.targetId;
        return {
          ...bundle,
          ...(isRoot
            ? {
                title: folder.name || bundle.title,
                color: folder.color || bundle.color,
                icon: folder.icon,
              }
            : {}),
          folders: upsertById(bundle.folders, folder),
        };
      }
      const removed = removeById(bundle.folders, folder.id);
      if (removed.removed) {
        changed = true;
        return { ...bundle, folders: removed.items };
      }
      return bundle;
    }

    if (event.table === 'projects') {
      const project = projectFromCloud(event.newRow as Parameters<typeof projectFromCloud>[0]);
      const folderIds = new Set(bundle.folders.map((f) => f.id));
      const belongs =
        bundle.targetKind === 'workspace' ||
        (bundle.targetKind === 'workstream' &&
          (bundle.includeChildren !== false
            ? project.workstreamId === bundle.targetId ||
              Boolean(project.folderId && folderIds.has(project.folderId))
            : project.workstreamId === bundle.targetId && !project.folderId)) ||
        (bundle.targetKind === 'folder' && project.folderId === bundle.targetId) ||
        (bundle.targetKind === 'project' && project.id === bundle.targetId);
      if (belongs) {
        changed = true;
        const isRoot = bundle.targetKind === 'project' && project.id === bundle.targetId;
        return {
          ...bundle,
          ...(isRoot
            ? {
                title: project.title || bundle.title,
                color: project.color || bundle.color,
                icon: project.icon,
              }
            : {}),
          projects: upsertById(bundle.projects, project),
        };
      }
      const removed = removeById(bundle.projects, project.id);
      if (removed.removed) {
        changed = true;
        return { ...bundle, projects: removed.items };
      }
      return bundle;
    }

    if (event.table === 'life_tasks') {
      const task = taskFromCloud(event.newRow as Parameters<typeof taskFromCloud>[0]);
      const projectIds = new Set(bundle.projects.map((p) => p.id));
      const belongs =
        bundle.targetKind === 'workspace' ||
        (bundle.targetKind === 'workstream' &&
          (bundle.includeChildren !== false
            ? task.workstreamId === bundle.targetId ||
              Boolean(task.projectId && projectIds.has(task.projectId))
            : (task.workstreamId === bundle.targetId && !task.projectId) ||
              Boolean(task.projectId && projectIds.has(task.projectId)))) ||
        (bundle.targetKind === 'folder' &&
          bundle.includeChildren !== false &&
          Boolean(task.projectId && projectIds.has(task.projectId))) ||
        (bundle.targetKind === 'project' &&
          (task.projectId === bundle.targetId ||
            (bundle.includeChildren !== false &&
              Boolean(bundle.linkedDependencyTaskIds?.includes(task.id)))));
      if (belongs) {
        changed = true;
        return { ...bundle, tasks: upsertById(bundle.tasks, task) };
      }
      const removed = removeById(bundle.tasks, task.id);
      if (removed.removed) {
        changed = true;
        return { ...bundle, tasks: removed.items };
      }
      return bundle;
    }

    return bundle;
  });

  return { bundles: changed ? nextBundles : bundles, changed, needsRefetch };
}

export function subscribeWorkSharingRealtime(
  options: WorkSharingRealtimeOptions
): () => void {
  const {
    currentUserId,
    ownerIds,
    hasActiveOutgoingShares = false,
    onChange,
    onEvent,
    debounceMs = WORK_SHARING_LIMITS.defaultDebounceMs,
  } = options;
  if (!isSupabaseConfigured() || !currentUserId) return () => {};

  const partnerOwnerIds = ownerIds.filter((id) => Boolean(id) && id !== currentUserId);
  const subscribedOwnerIds = [
    ...new Set([
      ...partnerOwnerIds,
      ...(hasActiveOutgoingShares ? [currentUserId] : []),
    ]),
  ]
    .sort()
    .slice(0, 100);

  let timer: ReturnType<typeof setTimeout> | null = null;
  const scheduleChange = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      onChange();
    }, Math.max(100, debounceMs));
  };

  const handlePayload = (
    table: WorkRealtimeTable,
    payload: {
      eventType?: string;
      new?: Record<string, unknown> | null;
      old?: Record<string, unknown> | null;
    }
  ) => {
    const eventType =
      payload.eventType === 'INSERT' || payload.eventType === 'DELETE'
        ? payload.eventType
        : 'UPDATE';
    if (
      (table === 'projects' || table === 'life_tasks') &&
      eventType !== 'DELETE' &&
      payload.new &&
      typeof payload.new.space_id === 'string' &&
      payload.new.space_id !== 'work'
    ) {
      return;
    }
    if (onEvent) {
      onEvent({
        table,
        eventType,
        newRow: payload.new ?? null,
        oldRow: payload.old ?? null,
      });
    } else {
      scheduleChange();
    }
  };

  let channel = supabase
    .channel(`work-sharing-${currentUserId}-${Date.now()}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'share_grants',
        filter: `shared_with_user_id=eq.${currentUserId}`,
      },
      (payload) => handlePayload('share_grants', payload as { eventType?: string; new?: Record<string, unknown> | null; old?: Record<string, unknown> | null })
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'share_grants',
        filter: `invited_by_user_id=eq.${currentUserId}`,
      },
      (payload) => handlePayload('share_grants', payload as { eventType?: string; new?: Record<string, unknown> | null; old?: Record<string, unknown> | null })
    );

  // Subscribe to partner AND owner (when owner has active outgoing shares) work entity tables
  if (subscribedOwnerIds.length > 0) {
    const ownerFilter =
      subscribedOwnerIds.length === 1
        ? `user_id=eq.${subscribedOwnerIds[0]}`
        : `user_id=in.(${subscribedOwnerIds.join(',')})`;

    channel = channel
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'workstreams', filter: ownerFilter },
        (payload) => handlePayload('workstreams', payload as { eventType?: string; new?: Record<string, unknown> | null; old?: Record<string, unknown> | null })
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'work_folders', filter: ownerFilter },
        (payload) => handlePayload('work_folders', payload as { eventType?: string; new?: Record<string, unknown> | null; old?: Record<string, unknown> | null })
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'projects', filter: ownerFilter },
        (payload) => handlePayload('projects', payload as { eventType?: string; new?: Record<string, unknown> | null; old?: Record<string, unknown> | null })
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'life_tasks', filter: ownerFilter },
        (payload) => handlePayload('life_tasks', payload as { eventType?: string; new?: Record<string, unknown> | null; old?: Record<string, unknown> | null })
      );
  }

  channel.subscribe();

  return () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    void supabase.removeChannel(channel);
  };
}
