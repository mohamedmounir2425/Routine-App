import { db } from '../../../db/database';
import { syncAllWithCloud } from '../../../db/syncEngine';
import {
  copyTaskAttachmentFiles,
  removeTaskAttachmentFiles,
} from '../../../db/taskAttachmentStorage';
import { isSupabaseConfigured, supabase } from '../../../lib/supabase';
import type { TaskAttachment, WorkFolder, Workstream } from '../../../types';
import type { SharedWorkBundle } from './workSharingService';

export type WorkTransferEntityKind = 'project' | 'folder';
export type WorkTransferMode = 'move' | 'copy';
export type WorkTransferStrategy = 'same_owner_local' | 'same_owner_shared' | 'cross_owner';
export type WorkTransferStep =
  | 'syncing_source'
  | 'copying_records'
  | 'copying_attachments'
  | 'cleaning_source'
  | 'refreshing'
  | 'done';

export interface WorkTransferDestination {
  key: string;
  ownerId: string;
  ownerName: string;
  isShared: boolean;
  grantId?: string;
  workstreamId?: string;
  folderId: string | null;
  label: string;
  sublabel?: string;
  color: string;
  isFolder?: boolean;
}

export interface WorkTransferRequest {
  entityKind: WorkTransferEntityKind;
  sourceId: string;
  sourceTitle: string;
  sourceOwnerId: string;
  sourceOwnerName: string;
  sourceIsShared: boolean;
  canMoveSource: boolean;
  taskCount: number;
  attachmentCount: number;
  initialTarget?: WorkTransferDestination;
}

export interface WorkTransferResult {
  success: boolean;
  partialCopyCreated?: boolean;
  newFolderId?: string | null;
  newProjectIds?: string[];
  copiedProjectCount?: number;
  copiedTaskCount?: number;
  copiedAttachmentCount?: number;
  error?: string;
}

interface CopyRpcAttachmentEntry {
  oldTaskId: string;
  newTaskId: string;
  attachments: TaskAttachment[];
}

interface CopyRpcResponse {
  newFolderId?: string | null;
  newProjectIds?: string[];
  projectIdMap?: Record<string, string>;
  taskIdMap?: Record<string, string>;
  attachmentsToCopy?: CopyRpcAttachmentEntry[];
  copiedProjectCount?: number;
  copiedTaskCount?: number;
}

interface DeleteRpcResponse {
  deletedFolderId?: string | null;
  deletedProjectIds?: string[];
  deletedTaskIds?: string[];
}

export function classifyTransferStrategy(params: {
  currentUserId: string | null;
  sourceOwnerId: string;
  targetOwnerId: string;
}): WorkTransferStrategy {
  const { currentUserId, sourceOwnerId, targetOwnerId } = params;
  if (sourceOwnerId === targetOwnerId) {
    return currentUserId && sourceOwnerId === currentUserId
      ? 'same_owner_local'
      : 'same_owner_shared';
  }
  return 'cross_owner';
}

export function buildTransferDestinations(params: {
  currentUserId: string;
  currentUserLabel?: string;
  ownWorkstreams: Workstream[];
  ownFolders: WorkFolder[];
  sharedBundles: SharedWorkBundle[];
  entityKind: WorkTransferEntityKind;
  dir?: 'ltr' | 'rtl';
}): WorkTransferDestination[] {
  const {
    currentUserId,
    currentUserLabel,
    ownWorkstreams,
    ownFolders,
    sharedBundles,
    entityKind,
    dir = 'rtl',
  } = params;

  const isRtl = dir === 'rtl';
  const myLabel = currentUserLabel || (isRtl ? 'مساحاتي' : 'My Spaces');
  const results: WorkTransferDestination[] = [];
  const seen = new Set<string>();

  const pushUnique = (dest: WorkTransferDestination) => {
    const dedupeKey = `${dest.ownerId}:${dest.workstreamId ?? ''}:${dest.folderId ?? ''}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    results.push(dest);
  };

  // 1. Own non-archived Spaces (and Folders when moving/copying a List/Project)
  for (const ws of ownWorkstreams) {
    if (ws.isArchived) continue;
    pushUnique({
      key: `own:ws:${ws.id}`,
      ownerId: currentUserId,
      ownerName: myLabel,
      isShared: false,
      workstreamId: ws.id,
      folderId: null,
      label: ws.name,
      sublabel: myLabel,
      color: ws.color,
    });

    if (entityKind === 'project') {
      for (const fld of ownFolders) {
        if (fld.isArchived || fld.workstreamId !== ws.id) continue;
        pushUnique({
          key: `own:fld:${fld.id}`,
          ownerId: currentUserId,
          ownerName: myLabel,
          isShared: false,
          workstreamId: ws.id,
          folderId: fld.id,
          label: fld.name,
          sublabel: ws.name,
          color: fld.color,
          isFolder: true,
        });
      }
    }
  }

  // 2. Editable incoming Shared Spaces (and Folders when transferring a List/Project)
  for (const bundle of sharedBundles) {
    if (bundle.grant.permission !== 'edit') continue;
    const ownerId = bundle.grant.invitedByUserId;
    const ownerName = bundle.ownerName;

    const canPlaceFolderHere =
      bundle.targetKind === 'workspace' ||
      (bundle.targetKind === 'workstream' && bundle.includeChildren !== false);

    if (entityKind === 'folder' && !canPlaceFolderHere) continue;

    for (const ws of bundle.workstreams) {
      if (ws.isArchived) continue;
      // Only allow placing into a shared space if the grant actually covers this space
      const wsAllowed =
        bundle.targetKind === 'workspace' ||
        (bundle.targetKind === 'workstream' && ws.id === bundle.targetId);

      if (wsAllowed) {
        pushUnique({
          key: `shared:${bundle.grant.id}:ws:${ws.id}`,
          ownerId,
          ownerName,
          isShared: true,
          grantId: bundle.grant.id,
          workstreamId: ws.id,
          folderId: null,
          label: ws.name,
          sublabel: ownerName,
          color: ws.color,
        });
      }

      if (entityKind === 'project') {
        for (const fld of bundle.folders) {
          if (fld.isArchived || fld.workstreamId !== ws.id) continue;
          const fldAllowed =
            bundle.targetKind === 'workspace' ||
            (bundle.targetKind === 'workstream' && bundle.includeChildren !== false && ws.id === bundle.targetId) ||
            (bundle.targetKind === 'folder' && fld.id === bundle.targetId);
          if (!fldAllowed) continue;

          pushUnique({
            key: `shared:${bundle.grant.id}:fld:${fld.id}`,
            ownerId,
            ownerName,
            isShared: true,
            grantId: bundle.grant.id,
            workstreamId: ws.id,
            folderId: fld.id,
            label: fld.name,
            sublabel: `${ownerName} · ${ws.name}`,
            color: fld.color,
            isFolder: true,
          });
        }
      }
    }

    // Handle folder-only share grant where bundle.workstreams might be empty
    if (entityKind === 'project' && bundle.targetKind === 'folder') {
      for (const fld of bundle.folders) {
        if (fld.isArchived || fld.id !== bundle.targetId) continue;
        pushUnique({
          key: `shared:${bundle.grant.id}:fld:${fld.id}`,
          ownerId,
          ownerName,
          isShared: true,
          grantId: bundle.grant.id,
          workstreamId: fld.workstreamId,
          folderId: fld.id,
          label: fld.name,
          sublabel: ownerName,
          color: fld.color,
          isFolder: true,
        });
      }
    }
  }

  return results;
}

function formatTransferError(
  err: { code?: string; message?: string } | null | undefined,
  dir: 'ltr' | 'rtl'
): string {
  const msg = err?.message || '';
  if (
    err?.code === '42883' ||
    /work_copy_container_across_owners|work_delete_transferred_source/i.test(msg)
  ) {
    return dir === 'rtl'
      ? 'ميزة النقل/النسخ عبر المساحات المشتركة تحتاج تشغيل ملف التحديث supabase/migrations/20261231020000_work_cross_space_transfer_rpcs.sql في Supabase SQL Editor أولاً.'
      : 'Cross-space transfer RPCs are not installed yet. Run supabase/migrations/20261231020000_work_cross_space_transfer_rpcs.sql in Supabase SQL Editor first.';
  }
  if (err?.code === '42501') {
    return dir === 'rtl'
      ? 'ليست لديك صلاحية كافية لتنفيذ هذه العملية على المصدر أو الوجهة.'
      : 'Insufficient permission to transfer between the selected Spaces.';
  }
  return msg || (dir === 'rtl' ? 'تعذر إتمام عملية النقل/النسخ.' : 'Transfer failed.');
}

async function moveSameOwnerSharedContainer(params: {
  entityKind: WorkTransferEntityKind;
  sourceOwnerId: string;
  sourceId: string;
  target: WorkTransferDestination;
  dir: 'ltr' | 'rtl';
}): Promise<WorkTransferResult> {
  const { entityKind, sourceOwnerId, sourceId, target, dir } = params;
  const nowIso = new Date().toISOString();

  if (entityKind === 'folder') {
    if (!target.workstreamId) {
      return {
        success: false,
        error: dir === 'rtl' ? 'اختر مساحة وجهة لنقل المجلد.' : 'Select a target Space.',
      };
    }

    const fRes = await supabase
      .from('work_folders')
      .update({ workstream_id: target.workstreamId, updated_at: nowIso })
      .eq('id', sourceId)
      .eq('user_id', sourceOwnerId);
    if (fRes.error) {
      return { success: false, error: formatTransferError(fRes.error, dir) };
    }

    const projQuery = await supabase
      .from('projects')
      .select('id')
      .eq('user_id', sourceOwnerId)
      .eq('space_id', 'work')
      .eq('folder_id', sourceId);
    if (projQuery.error) {
      return { success: false, error: formatTransferError(projQuery.error, dir) };
    }
    const projIds = (projQuery.data ?? []).map((r) => String(r.id));
    if (projIds.length > 0) {
      const pUpd = await supabase
        .from('projects')
        .update({ workstream_id: target.workstreamId })
        .eq('user_id', sourceOwnerId)
        .eq('space_id', 'work')
        .in('id', projIds);
      if (pUpd.error) {
        return { success: false, error: formatTransferError(pUpd.error, dir) };
      }

      const tUpd = await supabase
        .from('life_tasks')
        .update({ workstream_id: target.workstreamId, updated_at: nowIso })
        .eq('user_id', sourceOwnerId)
        .eq('space_id', 'work')
        .in('project_id', projIds);
      if (tUpd.error) {
        return { success: false, error: formatTransferError(tUpd.error, dir) };
      }
    }

    return {
      success: true,
      newFolderId: sourceId,
      newProjectIds: projIds,
      copiedProjectCount: projIds.length,
    };
  }

  // Same-owner shared project move
  const pUpd = await supabase
    .from('projects')
    .update({
      workstream_id: target.workstreamId ?? null,
      folder_id: target.folderId ?? null,
    })
    .eq('id', sourceId)
    .eq('user_id', sourceOwnerId)
    .eq('space_id', 'work');
  if (pUpd.error) {
    return { success: false, error: formatTransferError(pUpd.error, dir) };
  }

  const tUpd = await supabase
    .from('life_tasks')
    .update({ workstream_id: target.workstreamId ?? null, updated_at: nowIso })
    .eq('user_id', sourceOwnerId)
    .eq('space_id', 'work')
    .eq('project_id', sourceId);
  if (tUpd.error) {
    return { success: false, error: formatTransferError(tUpd.error, dir) };
  }

  return {
    success: true,
    newProjectIds: [sourceId],
    copiedProjectCount: 1,
  };
}

/**
 * Executes a safe Move or Copy of a Work List (`project`) or Folder (`folder`)
 * across Spaces (including Cross-Owner Shared Spaces).
 *
 * Cross-Owner Move ALWAYS follows the safe 3-step Storage sequence:
 *   1. RPC copies records into destination owner's namespace (source stays untouched).
 *   2. Client copies Storage attachment files to `<targetOwnerId>/<newTaskId>/...` and updates metadata.
 *   3. Only after Step 2 succeeds cleanly does RPC delete the source (triggering tombstones)
 *      and local Dexie purges matching IDs.
 */
export async function executeWorkContainerTransfer(params: {
  entityKind: WorkTransferEntityKind;
  mode: WorkTransferMode;
  sourceOwnerId: string;
  sourceId: string;
  target: WorkTransferDestination;
  currentUserId: string;
  dir?: 'ltr' | 'rtl';
  onProgress?: (step: WorkTransferStep) => void;
}): Promise<WorkTransferResult> {
  const {
    entityKind,
    mode,
    sourceOwnerId,
    sourceId,
    target,
    currentUserId,
    dir = 'rtl',
    onProgress,
  } = params;

  if (!isSupabaseConfigured()) {
    return {
      success: false,
      error:
        dir === 'rtl'
          ? 'النقل والنسخ عبر المساحات المشتركة يتطلب اتصالاً بالسحابة وتسجيل الدخول.'
          : 'Cross-space shared transfers require an online signed-in session.',
    };
  }

  if (!currentUserId) {
    return {
      success: false,
      error: dir === 'rtl' ? 'يجب تسجيل الدخول أولاً.' : 'Please sign in first.',
    };
  }

  const strategy = classifyTransferStrategy({
    currentUserId,
    sourceOwnerId,
    targetOwnerId: target.ownerId,
  });

  // Fast path: same-owner shared move (preserves IDs and Storage paths in place)
  if (strategy === 'same_owner_shared' && mode === 'move') {
    onProgress?.('cleaning_source');
    const res = await moveSameOwnerSharedContainer({
      entityKind,
      sourceOwnerId,
      sourceId,
      target,
      dir,
    });
    if (res.success) onProgress?.('done');
    return res;
  }

  // Ensure local edits on user's own source are pushed before RPC reads them
  if (sourceOwnerId === currentUserId) {
    onProgress?.('syncing_source');
    try {
      await syncAllWithCloud(currentUserId);
    } catch {
      return {
        success: false,
        error:
          dir === 'rtl'
            ? 'تعذرت مزامنة التغييرات المحلية قبل النقل. تأكد من اتصالك بالإنترنت وحاول مجدداً.'
            : 'Failed to sync local changes before transfer. Please check your connection.',
      };
    }
  }

  // STEP 1: RPC copies container & tasks to destination (source remains untouched!)
  onProgress?.('copying_records');
  const copyRes = await supabase.rpc('work_copy_container_across_owners', {
    p_entity_kind: entityKind,
    p_source_owner_id: sourceOwnerId,
    p_source_id: sourceId,
    p_target_owner_id: target.ownerId,
    p_target_workstream_id: target.workstreamId ?? null,
    p_target_folder_id: entityKind === 'folder' ? null : target.folderId ?? null,
  });

  if (copyRes.error || !copyRes.data) {
    return {
      success: false,
      error: formatTransferError(copyRes.error, dir),
    };
  }

  const copyPayload = copyRes.data as CopyRpcResponse;
  const attachmentsToCopy = Array.isArray(copyPayload.attachmentsToCopy)
    ? copyPayload.attachmentsToCopy
    : [];

  // STEP 2: Client copies Storage files while BOTH source & destination tasks exist!
  const oldAttachmentPaths: string[] = [];
  let copiedAttachmentCount = 0;

  if (attachmentsToCopy.length > 0) {
    onProgress?.('copying_attachments');
    for (const entry of attachmentsToCopy) {
      const sourceAtts = Array.isArray(entry.attachments) ? entry.attachments : [];
      if (sourceAtts.length === 0) continue;

      const copyFileRes = await copyTaskAttachmentFiles({
        targetOwnerId: target.ownerId,
        targetTaskId: entry.newTaskId,
        sourceAttachments: sourceAtts,
      });

      if (copyFileRes.failedCount > 0) {
        return {
          success: false,
          partialCopyCreated: true,
          newFolderId: copyPayload.newFolderId ?? null,
          newProjectIds: copyPayload.newProjectIds ?? [],
          error:
            dir === 'rtl'
              ? `تعذر نسخ بعض المرفقات (${copyFileRes.failedCount}). لم يتم حذف المصدر لحماية بياناتك. التفاصيل: ${copyFileRes.error || ''}`
              : `Failed to copy ${copyFileRes.failedCount} attachment(s). Source was NOT deleted to protect your data. ${copyFileRes.error || ''}`,
        };
      }

      const updRes = await supabase
        .from('life_tasks')
        .update({
          attachments: copyFileRes.copiedAttachments,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', target.ownerId)
        .eq('space_id', 'work')
        .eq('id', entry.newTaskId);

      if (updRes.error) {
        return {
          success: false,
          partialCopyCreated: true,
          newFolderId: copyPayload.newFolderId ?? null,
          newProjectIds: copyPayload.newProjectIds ?? [],
          error: formatTransferError(updRes.error, dir),
        };
      }

      copiedAttachmentCount += copyFileRes.copiedAttachments.length;
      for (const att of sourceAtts) {
        if (att.storagePath) oldAttachmentPaths.push(att.storagePath);
      }
    }
  }

  // STEP 3: Move mode ONLY — delete source rows via RPC (triggers tombstones) + clean local Dexie
  if (mode === 'move') {
    onProgress?.('cleaning_source');
    const delRes = await supabase.rpc('work_delete_transferred_source', {
      p_entity_kind: entityKind,
      p_source_owner_id: sourceOwnerId,
      p_source_id: sourceId,
    });

    if (delRes.error) {
      return {
        success: false,
        partialCopyCreated: true,
        newFolderId: copyPayload.newFolderId ?? null,
        newProjectIds: copyPayload.newProjectIds ?? [],
        error:
          dir === 'rtl'
            ? `تم إنشاء النسخة في الوجهة، لكن تعذر حذف المصدر: ${formatTransferError(delRes.error, dir)}`
            : `Destination copy succeeded, but source cleanup failed: ${formatTransferError(delRes.error, dir)}`,
      };
    }

    const delPayload = (delRes.data ?? {}) as DeleteRpcResponse;

    // Best-effort cleanup of old Storage objects after source row deletion
    if (oldAttachmentPaths.length > 0) {
      await removeTaskAttachmentFiles(oldAttachmentPaths);
    }

    // Purge deleted source records & pendingSync entries from local Dexie when source belonged to current user
    if (sourceOwnerId === currentUserId) {
      const delFolderId = delPayload.deletedFolderId ?? (entityKind === 'folder' ? sourceId : null);
      const delProjectIds = Array.isArray(delPayload.deletedProjectIds)
        ? delPayload.deletedProjectIds
        : [];
      const delTaskIds = Array.isArray(delPayload.deletedTaskIds)
        ? delPayload.deletedTaskIds
        : [];

      const delProjSet = new Set(delProjectIds);
      const delTaskSet = new Set(delTaskIds);

      await db.transaction('rw', [db.workFolders, db.projects, db.tasks, db.pendingSync], async () => {
        if (delFolderId) {
          await db.workFolders.delete(delFolderId);
        }
        if (delProjectIds.length > 0) {
          await db.projects.bulkDelete(delProjectIds);
        }
        if (delTaskIds.length > 0) {
          await db.tasks.bulkDelete(delTaskIds);
        }
        const pending = await db.pendingSync.toArray();
        const staleIds: number[] = [];
        for (const p of pending) {
          if (!p.id) continue;
          if (p.table === 'work_folders' && delFolderId && p.entityId === delFolderId) {
            staleIds.push(p.id);
          } else if (p.table === 'projects' && delProjSet.has(p.entityId)) {
            staleIds.push(p.id);
          } else if (p.table === 'life_tasks' && delTaskSet.has(p.entityId)) {
            staleIds.push(p.id);
          }
        }
        if (staleIds.length > 0) {
          await db.pendingSync.bulkDelete(staleIds);
        }
      });
    }
  }

  // Final sync refresh so local Dexie has the newly copied/deleted records & baselines
  onProgress?.('refreshing');
  if (sourceOwnerId === currentUserId || target.ownerId === currentUserId) {
    try {
      await syncAllWithCloud(currentUserId);
    } catch {
      // Non-fatal: cloud state is already consistent
    }
  }

  onProgress?.('done');
  return {
    success: true,
    newFolderId: copyPayload.newFolderId ?? null,
    newProjectIds: copyPayload.newProjectIds ?? [],
    copiedProjectCount: copyPayload.copiedProjectCount ?? 0,
    copiedTaskCount: copyPayload.copiedTaskCount ?? 0,
    copiedAttachmentCount,
  };
}
