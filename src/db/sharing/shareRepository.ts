import { db, type RoutineDatabase } from '../database';
import { CURRENT_WORKSPACE, workspaceGuard } from '../workspaceScope';
import { entityKey, SYNC_ENTITIES, syncFingerprint } from '../syncEntities';
import {
  assertSharePrivacyGuard,
  normalizeShareEmail,
  validateShareGrantRecord,
  type CreateShareGrantInput,
  type ShareGrant,
  type SharePermission,
  type ShareStatus,
} from './shareModel';

const makeId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `sg_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

const currentUserId = () => (CURRENT_WORKSPACE.startsWith('user:') ? CURRENT_WORKSPACE.slice(5) : 'guest');

function guard(database: RoutineDatabase) {
  if (database === db && CURRENT_WORKSPACE !== 'guest') {
    workspaceGuard.assertAccount(CURRENT_WORKSPACE.slice(5));
  }
}

async function queueShareSync(
  database: RoutineDatabase,
  row: ShareGrant,
  owner: string | null,
  action: 'upsert' | 'delete'
) {
  if (!owner || owner === 'guest') return;
  const entity = SYNC_ENTITIES.find(item => item.cloud === 'share_grants');
  if (!entity) return;
  const payload = entity.toCloud(owner, row as unknown as Record<string, unknown>);
  const key = entityKey('share_grants', row.id);
  if (!(await database.syncBaselines.get(key))) {
    await database.syncBaselines.put({
      key,
      table: 'share_grants',
      entityId: row.id,
      localKey: row.id,
      revision: 0,
      deleted: false,
      fingerprint: syncFingerprint(payload),
    });
  }
  await database.pendingSync
    .where('[userId+table+entityId]')
    .equals([owner, 'share_grants', row.id])
    .delete();
  await database.pendingSync.add({
    table: 'share_grants',
    entityId: row.id,
    userId: owner,
    action,
    data: action === 'upsert' ? payload : null,
    timestamp: new Date().toISOString(),
    retryCount: 0,
    status: 'pending',
  });
}

export async function createShareInvite(
  input: Omit<CreateShareGrantInput, 'invitedByUserId'> & { invitedByUserId?: string },
  database: RoutineDatabase = db,
  owner = currentUserId()
): Promise<ShareGrant> {
  const inviterId = input.invitedByUserId || owner;
  const email = normalizeShareEmail(input.invitedEmail);
  const spaceId = input.userSpaceId === undefined ? 'home' : input.userSpaceId;

  assertSharePrivacyGuard(spaceId);

  const now = new Date().toISOString();
  const grant: ShareGrant = {
    id: makeId(),
    invitedByUserId: inviterId,
    sharedWithUserId: null,
    invitedEmail: email,
    userSpaceId: spaceId,
    taskId: input.taskId ?? null,
    projectId: input.projectId ?? null,
    goalPlanId: input.goalPlanId ?? null,
    sectionScope: spaceId ? input.sectionScope : 'all',
    permission: input.permission,
    status: 'pending',
    invitedAt: now,
    respondedAt: null,
    revokedAt: null,
    partnerDisplayName: input.partnerDisplayName?.trim() || null,
  };

  validateShareGrantRecord(grant);

  await database.transaction(
    'rw',
    [database.shareGrants, database.pendingSync, database.syncBaselines],
    async () => {
      guard(database);
      const existing = await database.shareGrants
        .where('invitedEmail')
        .equals(email)
        .filter(
          g =>
            g.userSpaceId === grant.userSpaceId &&
            g.taskId === grant.taskId &&
            g.projectId === grant.projectId &&
            g.goalPlanId === grant.goalPlanId &&
            g.sectionScope === grant.sectionScope &&
            (g.status === 'pending' || g.status === 'accepted')
        )
        .first();
      if (existing) {
        throw new Error('توجد بالفعل دعوة نشطة أو معلقة لهذا البريد على نفس العنصر.');
      }
      await database.shareGrants.put(grant);
      await queueShareSync(database, grant, owner, 'upsert');
    }
  );

  return grant;
}

export async function listPlanShareGrants(
  goalPlanId: string,
  database: RoutineDatabase = db
): Promise<ShareGrant[]> {
  if (!goalPlanId) return [];
  const all = await database.shareGrants.toArray();
  return all
    .filter(g => g.goalPlanId === goalPlanId)
    .sort((a, b) => b.invitedAt.localeCompare(a.invitedAt));
}

export async function updateShareGrantPermission(
  id: string,
  permission: SharePermission,
  database: RoutineDatabase = db,
  owner = currentUserId()
): Promise<ShareGrant> {
  return database.transaction(
    'rw',
    [database.shareGrants, database.pendingSync, database.syncBaselines],
    async () => {
      guard(database);
      const existing = await database.shareGrants.get(id);
      if (!existing) throw new Error('سجل المشاركة غير موجود.');
      if (existing.status === 'revoked' || existing.status === 'declined') {
        throw new Error('لا يمكن تعديل صلاحية دعوة ملغاة أو مرفوضة.');
      }
      const updated: ShareGrant = { ...existing, permission };
      validateShareGrantRecord(updated);
      await database.shareGrants.put(updated);
      await queueShareSync(database, updated, owner, 'upsert');
      return updated;
    }
  );
}

export async function respondToShareInvite(
  id: string,
  decision: Extract<ShareStatus, 'accepted' | 'declined'>,
  responderUserId?: string,
  database: RoutineDatabase = db,
  owner = currentUserId()
): Promise<ShareGrant> {
  const now = new Date().toISOString();
  return database.transaction(
    'rw',
    [database.shareGrants, database.pendingSync, database.syncBaselines],
    async () => {
      guard(database);
      const existing = await database.shareGrants.get(id);
      if (!existing) throw new Error('الدعوة غير موجودة.');
      if (existing.status !== 'pending') {
        throw new Error('تم الرد على هذه الدعوة مسبقاً.');
      }
      const updated: ShareGrant = {
        ...existing,
        sharedWithUserId: responderUserId ?? existing.sharedWithUserId ?? (owner !== 'guest' ? owner : null),
        status: decision,
        respondedAt: now,
      };
      validateShareGrantRecord(updated);
      await database.shareGrants.put(updated);
      await queueShareSync(database, updated, owner, 'upsert');
      return updated;
    }
  );
}

export async function revokeShareGrant(
  id: string,
  database: RoutineDatabase = db,
  owner = currentUserId()
): Promise<ShareGrant> {
  const now = new Date().toISOString();
  return database.transaction(
    'rw',
    [database.shareGrants, database.pendingSync, database.syncBaselines],
    async () => {
      guard(database);
      const existing = await database.shareGrants.get(id);
      if (!existing) throw new Error('سجل المشاركة غير موجود.');
      const updated: ShareGrant = {
        ...existing,
        status: 'revoked',
        revokedAt: now,
      };
      validateShareGrantRecord(updated);
      await database.shareGrants.put(updated);
      await queueShareSync(database, updated, owner, 'upsert');
      return updated;
    }
  );
}
