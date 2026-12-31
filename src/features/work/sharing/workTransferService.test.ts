import type { ShareGrant } from '../../../db/sharing/shareModel';
import type { LifeProject, WorkFolder, Workstream } from '../../../types';
import type { SharedWorkBundle } from './workSharingService';
import {
  buildTransferDestinations,
  classifyTransferStrategy,
} from './workTransferService';

export function runWorkTransferServiceTests(): Array<{ name: string; passed: boolean }> {
  const results: Array<{ name: string; passed: boolean }> = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  // 1. Transfer strategy classification
  check(
    'workTransferService: classifyTransferStrategy distinguishes local, same-owner shared, and cross-owner',
    classifyTransferStrategy({ currentUserId: 'me', sourceOwnerId: 'me', targetOwnerId: 'me' }) === 'same_owner_local' &&
      classifyTransferStrategy({ currentUserId: 'me', sourceOwnerId: 'ahmed', targetOwnerId: 'ahmed' }) === 'same_owner_shared' &&
      classifyTransferStrategy({ currentUserId: 'me', sourceOwnerId: 'me', targetOwnerId: 'ahmed' }) === 'cross_owner' &&
      classifyTransferStrategy({ currentUserId: 'me', sourceOwnerId: 'ahmed', targetOwnerId: 'mona' }) === 'cross_owner'
  );

  // 2. Destination builder filters permissions, deduplicates overlapping grants, and blocks nested folders
  const ownWorkstreams: Workstream[] = [
    {
      id: 'my-ws',
      name: 'مساحتي',
      engagementType: 'full_time',
      color: '#3b82f6',
      sortOrder: 0,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'my-ws-arch',
      name: 'مؤرشفة',
      engagementType: 'personal',
      color: '#64748b',
      sortOrder: 1,
      isArchived: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  ];
  const ownFolders: WorkFolder[] = [
    {
      id: 'my-fld',
      workstreamId: 'my-ws',
      name: 'مجلدي',
      color: '#7b68ee',
      sortOrder: 0,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  ];

  const ahmedWs: Workstream = {
    id: 'ahmed-ws',
    name: 'فريق التطوير',
    engagementType: 'freelance',
    color: '#10b981',
    sortOrder: 0,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
  const ahmedFld: WorkFolder = {
    id: 'ahmed-fld',
    workstreamId: 'ahmed-ws',
    name: 'Sprint',
    color: '#f59e0b',
    sortOrder: 0,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
  const ahmedProj: LifeProject = {
    id: 'ahmed-p',
    title: 'API',
    spaceId: 'work',
    workstreamId: 'ahmed-ws',
    folderId: 'ahmed-fld',
    status: 'in_progress',
    createdAt: '2026-01-01T00:00:00Z',
    steps: [],
  };

  const makeGrant = (
    id: string,
    ownerId: string,
    permission: 'view' | 'edit',
    workstreamId?: string,
    folderId?: string
  ): ShareGrant => ({
    id,
    invitedByUserId: ownerId,
    sharedWithUserId: 'me',
    invitedEmail: null,
    userSpaceId: null,
    taskId: null,
    projectId: null,
    goalPlanId: null,
    workstreamId: workstreamId ?? null,
    folderId: folderId ?? null,
    sectionScope: 'all',
    permission,
    status: 'accepted',
    invitedAt: '2026-01-01T00:00:00Z',
    respondedAt: null,
    revokedAt: null,
  });

  const sharedBundles: SharedWorkBundle[] = [
    {
      grant: makeGrant('g1', 'ahmed', 'edit', 'ahmed-ws'),
      ownerName: 'أحمد',
      targetKind: 'workstream',
      targetId: 'ahmed-ws',
      title: 'فريق التطوير',
      color: '#10b981',
      includeChildren: true,
      workstreams: [ahmedWs],
      folders: [ahmedFld],
      projects: [ahmedProj],
      tasks: [],
    },
    // Overlapping grant for same ahmed-ws — should deduplicate
    {
      grant: makeGrant('g2', 'ahmed', 'edit', 'ahmed-ws'),
      ownerName: 'أحمد',
      targetKind: 'workstream',
      targetId: 'ahmed-ws',
      title: 'فريق التطوير',
      color: '#10b981',
      includeChildren: true,
      workstreams: [ahmedWs],
      folders: [ahmedFld],
      projects: [ahmedProj],
      tasks: [],
    },
    // View-only bundle — MUST NOT appear as write destination
    {
      grant: makeGrant('g3', 'mona', 'view', 'mona-ws'),
      ownerName: 'منى',
      targetKind: 'workstream',
      targetId: 'mona-ws',
      title: 'للقراءة فقط',
      color: '#ec4899',
      includeChildren: true,
      workstreams: [{ ...ahmedWs, id: 'mona-ws', name: 'للقراءة فقط' }],
      folders: [],
      projects: [],
      tasks: [],
    },
  ];

  const projectDests = buildTransferDestinations({
    currentUserId: 'me',
    ownWorkstreams,
    ownFolders,
    sharedBundles,
    entityKind: 'project',
    dir: 'rtl',
  });
  check(
    'workTransferService: project destinations include own + editable shared Spaces/Folders, exclude view-only/archived, deduplicate',
    projectDests.map((d) => `${d.ownerId}:${d.workstreamId}:${d.folderId ?? ''}`).join(',') ===
      'me:my-ws:,me:my-ws:my-fld,ahmed:ahmed-ws:,ahmed:ahmed-ws:ahmed-fld'
  );

  const folderDests = buildTransferDestinations({
    currentUserId: 'me',
    ownWorkstreams,
    ownFolders,
    sharedBundles,
    entityKind: 'folder',
    dir: 'rtl',
  });
  check(
    'workTransferService: folder destinations exclude folders (no nesting) and view-only shares',
    folderDests.map((d) => `${d.ownerId}:${d.workstreamId}:${d.folderId ?? ''}`).join(',') ===
      'me:my-ws:,ahmed:ahmed-ws:'
  );

  return results;
}
