import { db } from './database';
import { workspaceStorage } from './workspaceScope';
import {
  loadAllPlanFinancialMeta,
  loadPlanProofLogs,
  savePlanFinancialMeta,
} from './planMetaStore';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  syncSingleFinanceVault,
  syncSingleGoalCheckin,
  syncSingleGoalCheckinDelete,
  syncSingleGoalTarget,
  syncSingleGoalTargetDelete,
} from './syncEngine';
import type { FinanceVault } from '../features/finance/public';
import type { GoalCheckin, GoalTarget } from '../types';

export const PLANS_V2_META_MIGRATED_KEY = 'lifeos_plans_v2_meta_migrated_v1';

function genId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function dispatchTargetSync(target: GoalTarget): void {
  if (!isSupabaseConfigured()) return;
  void supabase.auth.getSession().then(({ data: { session } }) => {
    if (session?.user) void syncSingleGoalTarget(session.user.id, target);
  });
}

function dispatchTargetDeleteSync(targetId: string): void {
  if (!isSupabaseConfigured()) return;
  void supabase.auth.getSession().then(({ data: { session } }) => {
    if (session?.user) void syncSingleGoalTargetDelete(session.user.id, targetId);
  });
}

function dispatchCheckinSync(checkin: GoalCheckin): void {
  if (!isSupabaseConfigured()) return;
  void supabase.auth.getSession().then(({ data: { session } }) => {
    if (session?.user) void syncSingleGoalCheckin(session.user.id, checkin);
  });
}

function dispatchCheckinDeleteSync(checkinId: string): void {
  if (!isSupabaseConfigured()) return;
  void supabase.auth.getSession().then(({ data: { session } }) => {
    if (session?.user) void syncSingleGoalCheckinDelete(session.user.id, checkinId);
  });
}

function dispatchFinanceVaultSync(vault: FinanceVault): void {
  if (!isSupabaseConfigured()) return;
  void supabase.auth.getSession().then(({ data: { session } }) => {
    if (session?.user) void syncSingleFinanceVault(session.user.id, vault);
  });
}

export async function getPlanTargets(planId: string): Promise<GoalTarget[]> {
  const rows = await db.goalTargets.where('planId').equals(planId).toArray();
  return rows.sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt));
}

export async function getAllGoalTargets(): Promise<GoalTarget[]> {
  const rows = await db.goalTargets.toArray();
  return rows.sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt));
}

export async function saveGoalTarget(
  input: Omit<GoalTarget, 'id' | 'createdAt' | 'updatedAt' | 'sortOrder'> & {
    id?: string;
    sortOrder?: number;
    createdAt?: string;
  }
): Promise<GoalTarget> {
  const now = new Date().toISOString();
  const existing = input.id ? await db.goalTargets.get(input.id) : undefined;
  let sortOrder = input.sortOrder ?? existing?.sortOrder;
  if (sortOrder === undefined) {
    const siblings = await db.goalTargets.where('planId').equals(input.planId).toArray();
    sortOrder = siblings.reduce((max, t) => Math.max(max, t.sortOrder ?? 0), 0) + 1;
  }

  const target: GoalTarget = {
    ...existing,
    ...input,
    id: input.id || genId('gt'),
    startValue: Number.isFinite(input.startValue) ? input.startValue : 0,
    currentValue: Number.isFinite(input.currentValue) ? input.currentValue : 0,
    targetValue: Number.isFinite(input.targetValue) ? input.targetValue : 0,
    sortOrder,
    createdAt: input.createdAt ?? existing?.createdAt ?? now,
    updatedAt: now,
  };

  await db.goalTargets.put(target);
  dispatchTargetSync(target);

  if (target.kind === 'currency' && target.linkedVaultId) {
    const vault = await db.financeVaults.get(target.linkedVaultId);
    if (vault && vault.linkedPlanId !== target.planId) {
      const updatedVault: FinanceVault = {
        ...vault,
        linkedPlanId: target.planId,
        updatedAt: now,
      };
      await db.financeVaults.put(updatedVault);
      dispatchFinanceVaultSync(updatedVault);
    }
  }

  return target;
}

export async function incrementGoalTargetValue(
  targetId: string,
  delta: number
): Promise<GoalTarget | null> {
  const existing = await db.goalTargets.get(targetId);
  if (!existing || !Number.isFinite(delta)) return null;

  const now = new Date().toISOString();
  const linkedVault =
    existing.kind === 'currency' && existing.linkedVaultId
      ? await db.financeVaults.get(existing.linkedVaultId)
      : undefined;

  // Read latest balance directly from FinanceVault when linked so Finance deposits are never overwritten
  const baseValue = linkedVault
    ? Number(linkedVault.currentAmount || 0)
    : Number(existing.currentValue || 0);
  const nextValue = Math.max(0, baseValue + delta);

  const updated: GoalTarget = { ...existing, currentValue: nextValue, updatedAt: now };
  await db.goalTargets.put(updated);
  dispatchTargetSync(updated);

  if (updated.kind === 'currency') {
    savePlanFinancialMeta(updated.planId, {
      targetAmount: updated.targetValue,
      currentAmount: updated.currentValue,
      currency: updated.currency || 'ج.م',
    });
    if (linkedVault) {
      const nextVault: FinanceVault = {
        ...linkedVault,
        currentAmount: nextValue,
        linkedPlanId: linkedVault.linkedPlanId ?? updated.planId,
        updatedAt: now,
      };
      await db.financeVaults.put(nextVault);
      dispatchFinanceVaultSync(nextVault);
    }
  }

  return updated;
}

export async function deleteGoalTarget(targetId: string): Promise<void> {
  await db.goalTargets.delete(targetId);
  dispatchTargetDeleteSync(targetId);
}

export async function getPlanCheckins(planId: string): Promise<GoalCheckin[]> {
  const rows = await db.goalCheckins.where('planId').equals(planId).toArray();
  return rows.sort(
    (a, b) => b.logDate.localeCompare(a.logDate) || b.createdAt.localeCompare(a.createdAt)
  );
}

export async function getAllGoalCheckins(): Promise<GoalCheckin[]> {
  const rows = await db.goalCheckins.toArray();
  return rows.sort(
    (a, b) => b.logDate.localeCompare(a.logDate) || b.createdAt.localeCompare(a.createdAt)
  );
}

export async function saveGoalCheckin(
  input: Omit<GoalCheckin, 'id' | 'createdAt'> & { id?: string; createdAt?: string }
): Promise<GoalCheckin> {
  const now = new Date().toISOString();
  const checkin: GoalCheckin = {
    ...input,
    id: input.id || genId('gc'),
    note: String(input.note ?? ''),
    createdAt: input.createdAt ?? now,
  };

  await db.goalCheckins.put(checkin);
  dispatchCheckinSync(checkin);
  return checkin;
}

export async function deleteGoalCheckin(checkinId: string): Promise<void> {
  await db.goalCheckins.delete(checkinId);
  dispatchCheckinDeleteSync(checkinId);
}

/**
 * Convenience helper that keeps currency targets in Dexie primary while mirroring to legacy cache & linked FinanceVault.
 */
export async function upsertPlanCurrencyTarget(
  planId: string,
  meta: {
    targetAmount: number;
    currentAmount: number;
    currency?: string;
    title?: string;
    linkedVaultId?: string;
  }
): Promise<GoalTarget> {
  const cleanTarget = Math.max(0, Number.isFinite(meta.targetAmount) ? meta.targetAmount : 0);
  const cleanCurrent = Math.max(0, Number.isFinite(meta.currentAmount) ? meta.currentAmount : 0);
  const cleanCurrency = (meta.currency || 'ج.م').trim() || 'ج.م';

  const planTargets = await db.goalTargets.where('planId').equals(planId).toArray();
  const existing =
    (meta.linkedVaultId
      ? planTargets.find((t) => t.kind === 'currency' && t.linkedVaultId === meta.linkedVaultId)
      : undefined) ??
    planTargets.find((t) => t.kind === 'currency' && !t.linkedVaultId);

  const saved = await saveGoalTarget({
    id: existing?.id ?? `gt_fin_${planId}`,
    planId,
    title: meta.title?.trim() || existing?.title || 'الهدف المالي',
    kind: 'currency',
    startValue: existing?.startValue ?? 0,
    currentValue: cleanCurrent,
    targetValue: cleanTarget,
    currency: cleanCurrency,
    linkedVaultId: meta.linkedVaultId ?? existing?.linkedVaultId,
    sortOrder: existing?.sortOrder,
  });

  savePlanFinancialMeta(planId, {
    targetAmount: cleanTarget,
    currentAmount: cleanCurrent,
    currency: cleanCurrency,
  });

  if (saved.linkedVaultId) {
    const vault = await db.financeVaults.get(saved.linkedVaultId);
    if (vault && (vault.currentAmount !== cleanCurrent || vault.linkedPlanId !== planId)) {
      const nextVault: FinanceVault = {
        ...vault,
        currentAmount: cleanCurrent,
        linkedPlanId: vault.linkedPlanId ?? planId,
        updatedAt: new Date().toISOString(),
      };
      await db.financeVaults.put(nextVault);
      dispatchFinanceVaultSync(nextVault);
    }
  }

  return saved;
}

export async function incrementPlanCurrencyTarget(
  planId: string,
  delta: number
): Promise<GoalTarget | null> {
  if (!Number.isFinite(delta)) return null;
  const planTargets = await db.goalTargets.where('planId').equals(planId).toArray();
  const existing = planTargets.find((t) => t.kind === 'currency');
  if (!existing) return null;
  return incrementGoalTargetValue(existing.id, delta);
}

/**
 * One-time idempotent migration from legacy localStorage planMetaStore into Dexie goalTargets & goalCheckins.
 */
export async function migrateLegacyPlanMetaToDexie(options?: {
  force?: boolean;
}): Promise<{ migratedTargets: number; migratedCheckins: number }> {
  const alreadyMigrated = (() => {
    try {
      return workspaceStorage.getItem(PLANS_V2_META_MIGRATED_KEY) === '1';
    } catch {
      return false;
    }
  })();

  if (alreadyMigrated && !options?.force) {
    return { migratedTargets: 0, migratedCheckins: 0 };
  }

  const [plans, vaults, existingTargets, existingCheckins] = await Promise.all([
    db.plans.toArray(),
    db.financeVaults.toArray(),
    db.goalTargets.toArray(),
    db.goalCheckins.toArray(),
  ]);

  const planIds = new Set(plans.map((p) => p.id));
  const plansWithCurrencyTarget = new Set(
    existingTargets.filter((t) => t.kind === 'currency').map((t) => t.planId)
  );
  const existingCheckinIds = new Set(existingCheckins.map((c) => c.id));
  const now = new Date().toISOString();

  const targetsToCreate: GoalTarget[] = [];
  const finMetaMap = loadAllPlanFinancialMeta();
  for (const [planId, meta] of Object.entries(finMetaMap)) {
    if (!planIds.has(planId) || plansWithCurrencyTarget.has(planId)) continue;
    if (!meta || typeof meta.targetAmount !== 'number' || meta.targetAmount <= 0) continue;
    const matchedVault = vaults.find((v) => v.linkedPlanId === planId);
    const id = `gt_legacy_fin_${planId}`;
    targetsToCreate.push({
      id,
      planId,
      title: matchedVault?.title || 'الهدف المالي',
      kind: 'currency',
      startValue: 0,
      currentValue: Math.max(0, Number(meta.currentAmount || 0)),
      targetValue: Math.max(0, Number(meta.targetAmount)),
      currency: (meta.currency || 'ج.م').trim() || 'ج.م',
      linkedVaultId: matchedVault?.id,
      sortOrder: 0,
      createdAt: meta.updatedAt || now,
      updatedAt: meta.updatedAt || now,
    });
    plansWithCurrencyTarget.add(planId);
  }

  const checkinsToCreate: GoalCheckin[] = [];
  const proofLogs = loadPlanProofLogs();
  for (const log of proofLogs) {
    if (!log.planId || !planIds.has(log.planId)) continue;
    const id = `gc_legacy_${log.id}`;
    if (existingCheckinIds.has(id)) continue;
    checkinsToCreate.push({
      id,
      planId: log.planId,
      logDate: log.logDate,
      kind: log.durationMinutes ? 'focus' : 'proof',
      stepTitle: log.stepTitle,
      note: log.note || '',
      durationMinutes: log.durationMinutes,
      pointsAwarded: log.pointsAwarded,
      createdAt: log.createdAt || now,
    });
    existingCheckinIds.add(id);
  }

  if (targetsToCreate.length > 0 || checkinsToCreate.length > 0) {
    await db.transaction('rw', [db.goalTargets, db.goalCheckins], async () => {
      if (targetsToCreate.length > 0) await db.goalTargets.bulkPut(targetsToCreate);
      if (checkinsToCreate.length > 0) await db.goalCheckins.bulkPut(checkinsToCreate);
    });
    targetsToCreate.forEach(dispatchTargetSync);
    checkinsToCreate.forEach(dispatchCheckinSync);
  }

  try {
    workspaceStorage.setItem(PLANS_V2_META_MIGRATED_KEY, '1');
  } catch {
    // ignore storage errors
  }

  return {
    migratedTargets: targetsToCreate.length,
    migratedCheckins: checkinsToCreate.length,
  };
}
